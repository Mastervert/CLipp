import type { Database as BetterSqlite3Database, Statement } from 'better-sqlite3'
import {
  MAX_CLIP_LENGTH,
  type Clip,
  type ClipType,
  type ClipsQueryPayload,
  type RetentionDays
} from '../../shared/types'
import {
  detectClipType,
  validateClipContent,
  validateClipRename,
  validateClipSetFolder,
  validateClipsQuery,
  validatePositiveIntId
} from '../../shared/validators'
import { CryptoVault, VaultLockedError } from '../security/crypto-vault'

interface ClipRow {
  id: number
  content: string
  content_hash: string
  title: string | null
  folder_id: number | null
  type: ClipType
  is_pinned: number
  copy_count: number
  created_at: number
  updated_at: number
}

interface UpsertParams {
  content: string
  contentHash: string
  type: ClipType
  now: number
}

interface FilterLimitSqlParams {
  filter: string
  folderId: number | null
  limit: number
}

interface FilterAllSqlParams {
  filter: string
  folderId: number | null
}

const MS_PER_DAY = 86_400_000

/**
 * Escapes SQLite LIKE wildcards (%, _) and the escape character itself (\)
 * for literal SQLite LIKE queries when needed.
 */
export function escapeSqliteLike(term: string): string {
  return term.replace(/[\\%_]/g, '\\$&')
}

function mapRowToDecryptedClip(
  row: ClipRow,
  plaintextContent: string,
  plaintextTitle: string | null
): Clip {
  return {
    id: row.id,
    content: plaintextContent,
    contentHash: row.content_hash,
    title: plaintextTitle,
    folderId: row.folder_id,
    type: row.type,
    isPinned: row.is_pinned === 1,
    copyCount: row.copy_count,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  }
}

export class ClipsRepository {
  private readonly vault: CryptoVault
  private readonly stmtUpsert: Statement<UpsertParams, ClipRow>
  private readonly stmtGetById: Statement<{ id: number }, ClipRow>
  private readonly stmtQueryNewestLimit: Statement<FilterLimitSqlParams, ClipRow>
  private readonly stmtQueryMostUsedLimit: Statement<FilterLimitSqlParams, ClipRow>
  private readonly stmtQueryNewestAll: Statement<FilterAllSqlParams, ClipRow>
  private readonly stmtQueryMostUsedAll: Statement<FilterAllSqlParams, ClipRow>
  private readonly stmtIncrementCopy: Statement<{ id: number }, ClipRow>
  private readonly stmtTogglePin: Statement<{ id: number }, ClipRow>
  private readonly stmtRenameClip: Statement<{ id: number; title: string | null }, ClipRow>
  private readonly stmtAssignFolder: Statement<{ id: number; folderId: number | null }, ClipRow>
  private readonly stmtDeleteById: Statement<{ id: number }>
  private readonly stmtClearUnpinned: Statement<[]>
  private readonly stmtClearAll: Statement<[]>
  private readonly stmtPurgeExpired: Statement<{ cutoffMs: number }>

  constructor(db: BetterSqlite3Database, vault: CryptoVault) {
    this.vault = vault

    this.stmtUpsert = db.prepare<UpsertParams, ClipRow>(`
      INSERT INTO clips (content, content_hash, title, folder_id, type, is_pinned, copy_count, created_at, updated_at)
      VALUES (@content, @contentHash, NULL, NULL, @type, 0, 1, @now, @now)
      ON CONFLICT(content_hash) DO UPDATE SET
        content = excluded.content,
        updated_at = excluded.updated_at,
        copy_count = clips.copy_count + 1
      RETURNING id, content, content_hash, title, folder_id, type, is_pinned, copy_count, created_at, updated_at
    `)

    this.stmtGetById = db.prepare<{ id: number }, ClipRow>(`
      SELECT id, content, content_hash, title, folder_id, type, is_pinned, copy_count, created_at, updated_at
      FROM clips
      WHERE id = @id
    `)

    this.stmtQueryNewestLimit = db.prepare<FilterLimitSqlParams, ClipRow>(`
      SELECT id, content, content_hash, title, folder_id, type, is_pinned, copy_count, created_at, updated_at
      FROM clips
      WHERE (
        @filter = 'all'
        OR (@filter = 'pinned' AND is_pinned = 1)
        OR (@filter = 'links'  AND type = 'link')
        OR (@filter = 'text'   AND type = 'text')
      )
      AND (@folderId IS NULL OR folder_id = @folderId)
      ORDER BY updated_at DESC, id DESC
      LIMIT @limit
    `)

    this.stmtQueryMostUsedLimit = db.prepare<FilterLimitSqlParams, ClipRow>(`
      SELECT id, content, content_hash, title, folder_id, type, is_pinned, copy_count, created_at, updated_at
      FROM clips
      WHERE (
        @filter = 'all'
        OR (@filter = 'pinned' AND is_pinned = 1)
        OR (@filter = 'links'  AND type = 'link')
        OR (@filter = 'text'   AND type = 'text')
      )
      AND (@folderId IS NULL OR folder_id = @folderId)
      ORDER BY copy_count DESC, updated_at DESC, id DESC
      LIMIT @limit
    `)

    this.stmtQueryNewestAll = db.prepare<FilterAllSqlParams, ClipRow>(`
      SELECT id, content, content_hash, title, folder_id, type, is_pinned, copy_count, created_at, updated_at
      FROM clips
      WHERE (
        @filter = 'all'
        OR (@filter = 'pinned' AND is_pinned = 1)
        OR (@filter = 'links'  AND type = 'link')
        OR (@filter = 'text'   AND type = 'text')
      )
      AND (@folderId IS NULL OR folder_id = @folderId)
      ORDER BY updated_at DESC, id DESC
    `)

    this.stmtQueryMostUsedAll = db.prepare<FilterAllSqlParams, ClipRow>(`
      SELECT id, content, content_hash, title, folder_id, type, is_pinned, copy_count, created_at, updated_at
      FROM clips
      WHERE (
        @filter = 'all'
        OR (@filter = 'pinned' AND is_pinned = 1)
        OR (@filter = 'links'  AND type = 'link')
        OR (@filter = 'text'   AND type = 'text')
      )
      AND (@folderId IS NULL OR folder_id = @folderId)
      ORDER BY copy_count DESC, updated_at DESC, id DESC
    `)

    this.stmtIncrementCopy = db.prepare<{ id: number }, ClipRow>(`
      UPDATE clips
      SET copy_count = copy_count + 1
      WHERE id = @id
      RETURNING id, content, content_hash, title, folder_id, type, is_pinned, copy_count, created_at, updated_at
    `)

    this.stmtTogglePin = db.prepare<{ id: number }, ClipRow>(`
      UPDATE clips
      SET is_pinned = CASE WHEN is_pinned = 1 THEN 0 ELSE 1 END
      WHERE id = @id
      RETURNING id, content, content_hash, title, folder_id, type, is_pinned, copy_count, created_at, updated_at
    `)

    this.stmtRenameClip = db.prepare<{ id: number; title: string | null }, ClipRow>(`
      UPDATE clips
      SET title = @title
      WHERE id = @id
      RETURNING id, content, content_hash, title, folder_id, type, is_pinned, copy_count, created_at, updated_at
    `)

    this.stmtAssignFolder = db.prepare<{ id: number; folderId: number | null }, ClipRow>(`
      UPDATE clips
      SET folder_id = @folderId
      WHERE id = @id
      RETURNING id, content, content_hash, title, folder_id, type, is_pinned, copy_count, created_at, updated_at
    `)

    this.stmtDeleteById = db.prepare<{ id: number }>(`
      DELETE FROM clips
      WHERE id = @id
    `)

    this.stmtClearUnpinned = db.prepare<[]>(`
      DELETE FROM clips
      WHERE is_pinned = 0
    `)

    this.stmtClearAll = db.prepare<[]>(`
      DELETE FROM clips
    `)

    this.stmtPurgeExpired = db.prepare<{ cutoffMs: number }>(`
      DELETE FROM clips
      WHERE is_pinned = 0
        AND updated_at < @cutoffMs
    `)
  }

  private assertUnlocked(): void {
    if (!this.vault.isUnlocked()) {
      throw new VaultLockedError()
    }
  }

  private tryDecryptRow(row: ClipRow): Clip | null {
    try {
      const plaintextContent = this.vault.decryptText(row.content)
      const plaintextTitle = row.title !== null ? this.vault.decryptText(row.title) : null
      return mapRowToDecryptedClip(row, plaintextContent, plaintextTitle)
    } catch (err) {
      console.error(`[ClipsRepository] Failed to decrypt clip id=${row.id}:`, err)
      return null
    }
  }

  /**
   * Validates, computes HMAC-SHA256, encrypts with AES-256-GCM, and upserts clipboard text.
   * Preserves existing `title`, `folder_id`, `is_pinned`, and `created_at` on duplicate copies.
   */
  captureClip(rawContent: unknown, now: number = Date.now()): Clip | null {
    if (!this.vault.isUnlocked()) {
      return null
    }

    if (typeof rawContent === 'string' && rawContent.length > MAX_CLIP_LENGTH) {
      console.warn(
        `[ClipsRepository] Oversized clipboard content skipped (${rawContent.length} chars > ${MAX_CLIP_LENGTH}).`
      )
      return null
    }

    const validContent = validateClipContent(rawContent)
    if (validContent === null) {
      return null
    }

    try {
      const contentHash = this.vault.computeContentHmac(validContent)
      const encryptedContent = this.vault.encryptText(validContent)
      const type = detectClipType(validContent)

      const row = this.stmtUpsert.get({
        content: encryptedContent,
        contentHash,
        type,
        now
      })
      if (!row) {
        return null
      }
      const plaintextTitle = row.title !== null ? this.vault.decryptText(row.title) : null
      return mapRowToDecryptedClip(row, validContent, plaintextTitle)
    } catch (err) {
      console.error('[ClipsRepository] Failed to encrypt/upsert clip:', err)
      return null
    }
  }

  getClipById(rawId: number): Clip | null {
    this.assertUnlocked()
    const { id } = validatePositiveIntId({ id: rawId })
    const row = this.stmtGetById.get({ id })
    if (!row) {
      return null
    }
    return this.tryDecryptRow(row)
  }

  /**
   * Queries clips by category filter, optional folderId, and sort order.
   * Decrypts `title` and `content` in memory in the main process and matches search
   * case-insensitively against BOTH `title` and `content`.
   */
  queryClips(payload: ClipsQueryPayload): Clip[] {
    this.assertUnlocked()
    const { search, filter, sortBy, folderId, limit } = validateClipsQuery(payload)

    if (search.length === 0) {
      const stmt =
        sortBy === 'most_used' ? this.stmtQueryMostUsedLimit : this.stmtQueryNewestLimit
      const rows = stmt.all({ filter, folderId, limit })
      const results: Clip[] = []
      for (const row of rows) {
        const clip = this.tryDecryptRow(row)
        if (clip) {
          results.push(clip)
        }
      }
      return results
    }

    const normalizedNeedle = search.toLowerCase()
    const stmt = sortBy === 'most_used' ? this.stmtQueryMostUsedAll : this.stmtQueryNewestAll
    const rows = stmt.all({ filter, folderId })
    const matched: Clip[] = []

    for (const row of rows) {
      const clip = this.tryDecryptRow(row)
      if (!clip) {
        continue
      }
      const titleMatches =
        clip.title !== null && clip.title.toLowerCase().includes(normalizedNeedle)
      const contentMatches = clip.content.toLowerCase().includes(normalizedNeedle)

      if (titleMatches || contentMatches) {
        matched.push(clip)
        if (matched.length >= limit) {
          break
        }
      }
    }

    return matched
  }

  renameClip(rawId: number, rawTitle: string | null): Clip | null {
    this.assertUnlocked()
    const { id, title } = validateClipRename({ id: rawId, title: rawTitle })
    const encryptedTitle = title !== null ? this.vault.encryptText(title) : null

    try {
      const row = this.stmtRenameClip.get({ id, title: encryptedTitle })
      return row ? this.tryDecryptRow(row) : null
    } catch (err) {
      console.error('[ClipsRepository] Failed to rename clip:', err)
      return null
    }
  }

  assignClipFolder(rawClipId: number, rawFolderId: number | null): Clip | null {
    this.assertUnlocked()
    const { id, folderId } = validateClipSetFolder({ id: rawClipId, folderId: rawFolderId })

    try {
      const row = this.stmtAssignFolder.get({ id, folderId })
      return row ? this.tryDecryptRow(row) : null
    } catch (err) {
      console.error('[ClipsRepository] Failed to assign clip folder:', err)
      return null
    }
  }

  incrementCopyCount(rawId: number): Clip | null {
    this.assertUnlocked()
    const { id } = validatePositiveIntId({ id: rawId })
    try {
      const row = this.stmtIncrementCopy.get({ id })
      return row ? this.tryDecryptRow(row) : null
    } catch (err) {
      console.error('[ClipsRepository] Failed to increment copy count:', err)
      return null
    }
  }

  togglePin(rawId: number): Clip | null {
    this.assertUnlocked()
    const { id } = validatePositiveIntId({ id: rawId })
    try {
      const row = this.stmtTogglePin.get({ id })
      return row ? this.tryDecryptRow(row) : null
    } catch (err) {
      console.error('[ClipsRepository] Failed to toggle pin state:', err)
      return null
    }
  }

  deleteClip(rawId: number): boolean {
    this.assertUnlocked()
    const { id } = validatePositiveIntId({ id: rawId })
    try {
      const info = this.stmtDeleteById.run({ id })
      return info.changes > 0
    } catch (err) {
      console.error('[ClipsRepository] Failed to delete clip:', err)
      return false
    }
  }

  clearClips(includePinned: boolean): number {
    try {
      const info = includePinned ? this.stmtClearAll.run() : this.stmtClearUnpinned.run()
      return info.changes
    } catch (err) {
      console.error('[ClipsRepository] Failed to clear clips:', err)
      return 0
    }
  }

  purgeExpiredUnpinned(retentionDays: RetentionDays, now: number = Date.now()): number {
    const cutoffMs = now - retentionDays * MS_PER_DAY
    try {
      const info = this.stmtPurgeExpired.run({ cutoffMs })
      return info.changes
    } catch (err) {
      console.error('[ClipsRepository] Failed to purge expired clips:', err)
      return 0
    }
  }
}
