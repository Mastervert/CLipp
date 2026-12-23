import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  randomBytes,
  scrypt,
  timingSafeEqual
} from 'node:crypto'
import type { Database as BetterSqlite3Database } from 'better-sqlite3'
import type {
  VaultChangePasswordResult,
  VaultStatus,
  VaultUnlockResult
} from '../../shared/types'
import { validateChangePassword, validateMasterPassword } from '../../shared/validators'
import type { SettingsRepository } from '../db/settings.repo'

const SCRYPT_N = 16_384
const SCRYPT_R = 8
const SCRYPT_P = 1
const SCRYPT_KEYLEN = 64
const SCRYPT_MAXMEM = 32 * 1024 * 1024

const SALT_BYTES = 16
const KEY_BYTES = 32
const GCM_IV_BYTES = 12
const GCM_TAG_BYTES = 16

const CIPHER_ALGORITHM = 'aes-256-gcm'
const PAYLOAD_VERSION = 'v1'
const VERIFIER_DOMAIN_STRING = 'clipp:vault:verifier:v1'

const HEX_24_REGEX = /^[0-9a-f]{24}$/i
const HEX_32_REGEX = /^[0-9a-f]{32}$/i
const HEX_EVEN_REGEX = /^(?:[0-9a-f]{2})*$/i

const MAX_BACKOFF_MS = 30_000

export class VaultLockedError extends Error {
  constructor(message = 'Vault is locked. Unlock CLipp to access clipboard history.') {
    super(message)
    this.name = 'VaultLockedError'
  }
}

export class VaultOperationError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'VaultOperationError'
  }
}

export class VaultTamperError extends Error {
  constructor(message = 'Encrypted clip failed integrity verification.') {
    super(message)
    this.name = 'VaultTamperError'
  }
}

function deriveSplitKeys(
  password: string,
  salt: Buffer
): Promise<{ encKey: Buffer; hmacKey: Buffer }> {
  const normalizedPassword = password.normalize('NFKC')

  return new Promise((resolve, reject) => {
    scrypt(
      normalizedPassword,
      salt,
      SCRYPT_KEYLEN,
      {
        N: SCRYPT_N,
        r: SCRYPT_R,
        p: SCRYPT_P,
        maxmem: SCRYPT_MAXMEM
      },
      (err, derivedKey) => {
        if (err) {
          reject(err)
          return
        }

        try {
          const encKey = Buffer.alloc(KEY_BYTES)
          const hmacKey = Buffer.alloc(KEY_BYTES)
          derivedKey.copy(encKey, 0, 0, KEY_BYTES)
          derivedKey.copy(hmacKey, 0, KEY_BYTES, KEY_BYTES * 2)
          resolve({ encKey, hmacKey })
        } finally {
          // Zero-fill combined 64-byte output buffer immediately
          derivedKey.fill(0)
        }
      }
    )
  })
}

function computeVerifierBuffer(hmacKey: Buffer): Buffer {
  return createHmac('sha256', hmacKey).update(VERIFIER_DOMAIN_STRING, 'utf8').digest()
}

function encryptWithKey(encKey: Buffer, plaintext: string): string {
  const iv = randomBytes(GCM_IV_BYTES)
  const cipher = createCipheriv(CIPHER_ALGORITHM, encKey, iv, {
    authTagLength: GCM_TAG_BYTES
  })
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()])
  const authTag = cipher.getAuthTag()
  return `${PAYLOAD_VERSION}:${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('hex')}`
}

function decryptWithKey(encKey: Buffer, payload: string): string {
  if (typeof payload !== 'string') {
    throw new VaultTamperError('Encrypted payload must be a string.')
  }

  const parts = payload.split(':')
  if (parts.length !== 4) {
    throw new VaultTamperError('Malformed encrypted payload structure.')
  }

  const [version, ivHex, authTagHex, ciphertextHex] = parts as [string, string, string, string]
  if (
    version !== PAYLOAD_VERSION ||
    !HEX_24_REGEX.test(ivHex) ||
    !HEX_32_REGEX.test(authTagHex) ||
    !HEX_EVEN_REGEX.test(ciphertextHex)
  ) {
    throw new VaultTamperError('Malformed encrypted payload fields.')
  }

  try {
    const iv = Buffer.from(ivHex, 'hex')
    const authTag = Buffer.from(authTagHex, 'hex')
    const ciphertext = Buffer.from(ciphertextHex, 'hex')

    const decipher = createDecipheriv(CIPHER_ALGORITHM, encKey, iv, {
      authTagLength: GCM_TAG_BYTES
    })
    decipher.setAuthTag(authTag)

    const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()])
    return decrypted.toString('utf8')
  } catch {
    throw new VaultTamperError('Clip authentication failed or ciphertext was tampered with.')
  }
}

function computeHmacWithKey(hmacKey: Buffer, plaintext: string): string {
  return createHmac('sha256', hmacKey).update(plaintext, 'utf8').digest('hex')
}

export class CryptoVault {
  private readonly db: BetterSqlite3Database
  private readonly settingsRepo: SettingsRepository
  private readonly onVaultResetData: () => void
  private readonly stateListeners = new Set<(status: VaultStatus) => void>()

  private encKey: Buffer | null = null
  private hmacKey: Buffer | null = null
  private failedAttempts = 0
  private lockedOutUntilMs = 0
  private isAuthInProgress = false

  constructor(
    db: BetterSqlite3Database,
    settingsRepo: SettingsRepository,
    onVaultResetData: () => void
  ) {
    this.db = db
    this.settingsRepo = settingsRepo
    this.onVaultResetData = onVaultResetData
  }

  isInitialized(): boolean {
    return this.settingsRepo.getVaultCredentials() !== null
  }

  isUnlocked(): boolean {
    return this.encKey !== null && this.hmacKey !== null
  }

  getRetryAfterMs(now: number = Date.now()): number {
    return Math.max(0, this.lockedOutUntilMs - now)
  }

  getStatus(): VaultStatus {
    return {
      isInitialized: this.isInitialized(),
      isUnlocked: this.isUnlocked(),
      failedAttempts: this.failedAttempts,
      retryAfterMs: this.getRetryAfterMs()
    }
  }

  onStateChanged(listener: (status: VaultStatus) => void): () => void {
    this.stateListeners.add(listener)
    return () => {
      this.stateListeners.delete(listener)
    }
  }

  private emitStateChanged(): void {
    const status = this.getStatus()
    for (const listener of this.stateListeners) {
      try {
        listener(status)
      } catch (err) {
        console.error('[CryptoVault] State listener error:', err)
      }
    }
  }

  private wipeKeysInMemory(): void {
    if (this.encKey) {
      this.encKey.fill(0)
      this.encKey = null
    }
    if (this.hmacKey) {
      this.hmacKey.fill(0)
      this.hmacKey = null
    }
  }

  private recordFailedAuthAttempt(): void {
    this.failedAttempts += 1
    const backoffMs =
      this.failedAttempts <= 2
        ? 500 * this.failedAttempts
        : Math.min(MAX_BACKOFF_MS, 1_000 * Math.pow(2, this.failedAttempts - 2))
    this.lockedOutUntilMs = Date.now() + backoffMs
  }

  async setup(rawPassword: string): Promise<VaultStatus> {
    if (this.isAuthInProgress) {
      throw new VaultOperationError('Authentication is already in progress.')
    }

    const { password } = validateMasterPassword({ password: rawPassword })

    if (this.isInitialized()) {
      throw new VaultOperationError(
        'Master password is already configured. Unlock or reset the vault instead.'
      )
    }

    this.isAuthInProgress = true
    try {
      const salt = randomBytes(SALT_BYTES)
      const { encKey, hmacKey } = await deriveSplitKeys(password, salt)

      try {
        const verifierBuf = computeVerifierBuffer(hmacKey)
        try {
          this.settingsRepo.setVaultCredentials(salt.toString('hex'), verifierBuf.toString('hex'))
        } finally {
          verifierBuf.fill(0)
        }

        this.wipeKeysInMemory()
        this.encKey = encKey
        this.hmacKey = hmacKey
        this.failedAttempts = 0
        this.lockedOutUntilMs = 0

        this.emitStateChanged()
        return this.getStatus()
      } catch (err) {
        encKey.fill(0)
        hmacKey.fill(0)
        throw err
      }
    } finally {
      this.isAuthInProgress = false
    }
  }

  async unlock(rawPassword: string): Promise<VaultUnlockResult> {
    if (this.isAuthInProgress) {
      return {
        unlocked: false,
        status: this.getStatus(),
        error: 'Authentication is already in progress.'
      }
    }

    const { password } = validateMasterPassword({ password: rawPassword })

    const credentials = this.settingsRepo.getVaultCredentials()
    if (!credentials) {
      throw new VaultOperationError('Vault has not been initialized yet.')
    }

    const retryAfterMs = this.getRetryAfterMs()
    if (retryAfterMs > 0) {
      const seconds = Math.ceil(retryAfterMs / 1000)
      return {
        unlocked: false,
        status: this.getStatus(),
        error: `Too many failed attempts. Try again in ${seconds}s.`
      }
    }

    this.isAuthInProgress = true
    try {
      const salt = Buffer.from(credentials.saltHex, 'hex')
      const expectedVerifier = Buffer.from(credentials.verifierHex, 'hex')
      const { encKey, hmacKey } = await deriveSplitKeys(password, salt)
      const candidateVerifier = computeVerifierBuffer(hmacKey)

      let isMatch = false
      try {
        isMatch =
          candidateVerifier.length === expectedVerifier.length &&
          timingSafeEqual(candidateVerifier, expectedVerifier)
      } finally {
        candidateVerifier.fill(0)
        expectedVerifier.fill(0)
      }

      if (!isMatch) {
        encKey.fill(0)
        hmacKey.fill(0)
        this.recordFailedAuthAttempt()

        return {
          unlocked: false,
          status: this.getStatus(),
          error: 'Incorrect master password.'
        }
      }

      this.wipeKeysInMemory()
      this.encKey = encKey
      this.hmacKey = hmacKey
      this.failedAttempts = 0
      this.lockedOutUntilMs = 0

      this.emitStateChanged()
      return {
        unlocked: true,
        status: this.getStatus()
      }
    } finally {
      this.isAuthInProgress = false
    }
  }

  /**
   * Atomically changes the master password while the vault is unlocked:
   * 1. Verifies `currentPassword` using `timingSafeEqual` (guarded by `isAuthInProgress` + backoff).
   * 2. Derives fresh `newEncKey` & `newHmacKey` via `scrypt` with a new random 16-byte salt.
   * 3. Re-encrypts ALL clips (`content` + `title`), recomputes `content_hash`, re-encrypts ALL
   *    `folders.name`, and updates `vault_salt` + `vault_verifier` inside a single atomic SQLite transaction.
   * 4. On any failure, SQLite rolls back completely and `newEncKey`/`newHmacKey` are zero-filled.
   * 5. On commit, old keys are zero-filled and replaced with the new keys in memory.
   */
  async changePassword(
    rawCurrentPassword: string,
    rawNewPassword: string
  ): Promise<VaultChangePasswordResult> {
    if (!this.encKey || !this.hmacKey) {
      throw new VaultLockedError()
    }

    if (this.isAuthInProgress) {
      return {
        changed: false,
        status: this.getStatus(),
        error: 'Authentication is already in progress.'
      }
    }

    const { currentPassword, newPassword } = validateChangePassword({
      currentPassword: rawCurrentPassword,
      newPassword: rawNewPassword
    })

    const credentials = this.settingsRepo.getVaultCredentials()
    if (!credentials) {
      throw new VaultOperationError('Vault has not been initialized yet.')
    }

    const retryAfterMs = this.getRetryAfterMs()
    if (retryAfterMs > 0) {
      const seconds = Math.ceil(retryAfterMs / 1000)
      return {
        changed: false,
        status: this.getStatus(),
        error: `Too many failed attempts. Try again in ${seconds}s.`
      }
    }

    this.isAuthInProgress = true
    try {
      // 1. Verify currentPassword via scrypt + timingSafeEqual
      const existingSalt = Buffer.from(credentials.saltHex, 'hex')
      const expectedVerifier = Buffer.from(credentials.verifierHex, 'hex')
      const checkKeys = await deriveSplitKeys(currentPassword, existingSalt)
      const candidateVerifier = computeVerifierBuffer(checkKeys.hmacKey)

      let isCurrentMatch = false
      try {
        isCurrentMatch =
          candidateVerifier.length === expectedVerifier.length &&
          timingSafeEqual(candidateVerifier, expectedVerifier)
      } finally {
        candidateVerifier.fill(0)
        expectedVerifier.fill(0)
        checkKeys.encKey.fill(0)
        checkKeys.hmacKey.fill(0)
      }

      if (!isCurrentMatch) {
        this.recordFailedAuthAttempt()
        return {
          changed: false,
          status: this.getStatus(),
          error: 'Current master password is incorrect.'
        }
      }

      // 2. Derive new keys with a fresh random 16-byte salt
      const newSalt = randomBytes(SALT_BYTES)
      const newKeys = await deriveSplitKeys(newPassword, newSalt)
      const newVerifierBuf = computeVerifierBuffer(newKeys.hmacKey)
      const newSaltHex = newSalt.toString('hex')
      const newVerifierHex = newVerifierBuf.toString('hex')
      newVerifierBuf.fill(0)

      // Capture active old keys (verified non-null above)
      const oldEncKey = this.encKey
      const oldHmacKey = this.hmacKey
      if (!oldEncKey || !oldHmacKey) {
        newKeys.encKey.fill(0)
        newKeys.hmacKey.fill(0)
        throw new VaultLockedError()
      }

      // 3. Re-encrypt all clips, titles, HMACs, folders, and vault credentials in one atomic SQLite transaction
      const reencryptTx = this.db.transaction(() => {
        const clipRows = this.db
          .prepare<[], { id: number; content: string; title: string | null }>(
            `SELECT id, content, title FROM clips`
          )
          .all()

        const updateClipStmt = this.db.prepare<{
          id: number
          content: string
          contentHash: string
          title: string | null
        }>(
          `UPDATE clips
           SET content = @content, content_hash = @contentHash, title = @title
           WHERE id = @id`
        )

        for (const row of clipRows) {
          const plaintextContent = decryptWithKey(oldEncKey, row.content)
          const plaintextTitle = row.title !== null ? decryptWithKey(oldEncKey, row.title) : null

          const reencryptedContent = encryptWithKey(newKeys.encKey, plaintextContent)
          const recomputedHash = computeHmacWithKey(newKeys.hmacKey, plaintextContent)
          const reencryptedTitle =
            plaintextTitle !== null ? encryptWithKey(newKeys.encKey, plaintextTitle) : null

          updateClipStmt.run({
            id: row.id,
            content: reencryptedContent,
            contentHash: recomputedHash,
            title: reencryptedTitle
          })
        }

        const folderRows = this.db
          .prepare<[], { id: number; name: string }>(`SELECT id, name FROM folders`)
          .all()

        const updateFolderStmt = this.db.prepare<{ id: number; name: string }>(
          `UPDATE folders SET name = @name WHERE id = @id`
        )

        for (const row of folderRows) {
          const plaintextName = decryptWithKey(oldEncKey, row.name)
          const reencryptedName = encryptWithKey(newKeys.encKey, plaintextName)
          updateFolderStmt.run({ id: row.id, name: reencryptedName })
        }

        this.settingsRepo.writeVaultCredentialsInCurrentTx(newSaltHex, newVerifierHex)
      })

      try {
        reencryptTx()
      } catch (err) {
        // Transaction rolled back by better-sqlite3; wipe unused new keys and preserve old keys
        newKeys.encKey.fill(0)
        newKeys.hmacKey.fill(0)
        console.error('[CryptoVault] Atomic password change transaction failed:', err)
        throw new VaultOperationError(
          'Failed to re-encrypt vault data. Your existing password was not changed.'
        )
      }

      // 4. Commit succeeded: zero-fill old keys and activate new keys in memory
      oldEncKey.fill(0)
      oldHmacKey.fill(0)
      this.encKey = newKeys.encKey
      this.hmacKey = newKeys.hmacKey
      this.failedAttempts = 0
      this.lockedOutUntilMs = 0

      this.emitStateChanged()
      return {
        changed: true,
        status: this.getStatus()
      }
    } finally {
      this.isAuthInProgress = false
    }
  }

  lock(): VaultStatus {
    const wasUnlocked = this.isUnlocked()
    this.wipeKeysInMemory()
    if (wasUnlocked) {
      this.emitStateChanged()
    }
    return this.getStatus()
  }

  resetVault(): VaultStatus {
    this.wipeKeysInMemory()
    this.failedAttempts = 0
    this.lockedOutUntilMs = 0

    this.onVaultResetData()
    this.settingsRepo.clearVaultCredentials()

    this.emitStateChanged()
    return this.getStatus()
  }

  /**
   * Encrypts UTF-8 text using AES-256-GCM with a fresh 12-byte random IV.
   * Format: `v1:<ivHex>:<authTagHex>:<ciphertextHex>`
   */
  encryptText(plaintext: string): string {
    if (!this.encKey) {
      throw new VaultLockedError()
    }
    return encryptWithKey(this.encKey, plaintext)
  }

  /**
   * Verifies AES-256-GCM authentication tag and decrypts `v1:<ivHex>:<authTagHex>:<ciphertextHex>`.
   * Throws `VaultTamperError` if malformed or modified.
   */
  decryptText(payload: string): string {
    if (!this.encKey) {
      throw new VaultLockedError()
    }
    return decryptWithKey(this.encKey, payload)
  }

  /**
   * Computes keyed 64-char hex HMAC-SHA256 for deterministic deduplication without leaking plaintext hashes.
   */
  computeContentHmac(plaintext: string): string {
    if (!this.hmacKey) {
      throw new VaultLockedError()
    }
    return computeHmacWithKey(this.hmacKey, plaintext)
  }
}
