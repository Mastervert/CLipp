import { clipboard } from 'electron'
import koffi from 'koffi'
import type { Clip } from '../../shared/types'
import { validateClipContent } from '../../shared/validators'
import type { ClipsRepository } from '../db/clips.repo'
import type { CryptoVault } from '../security/crypto-vault'

const DEFAULT_POLL_INTERVAL_MS = 275

/**
 * Windows clipboard formats used by password managers (1Password, Bitwarden,
 * KeePass, LastPass, Windows Cloud Clipboard) to mark secrets/passwords.
 */
const EXCLUDE_MONITOR_FORMAT = 'ExcludeClipboardContentFromMonitorProcessing'
const CLIPBOARD_HISTORY_FORMAT = 'CanIncludeInClipboardHistory'
const CLIPBOARD_VIEWER_IGNORE_FORMAT = 'Clipboard Viewer Ignore'

function toElectronOsClipboardMime(rawFormatName: string): string {
  return `electron application/osclipboard;format="${rawFormatName}"`
}

const MIME_EXCLUDE_MONITOR = toElectronOsClipboardMime(EXCLUDE_MONITOR_FORMAT)
const MIME_CLIPBOARD_HISTORY = toElectronOsClipboardMime(CLIPBOARD_HISTORY_FORMAT)
const MIME_VIEWER_IGNORE = toElectronOsClipboardMime(CLIPBOARD_VIEWER_IGNORE_FORMAT)

interface Win32ClipboardFormatChecker {
  hasExcludeMonitor: () => boolean
  hasViewerIgnore: () => boolean
  hasClipboardHistoryFlag: () => boolean
}

function createWin32ClipboardFormatChecker(): Win32ClipboardFormatChecker | null {
  if (process.platform !== 'win32') {
    return null
  }

  try {
    const user32 = koffi.load('user32.dll')
    const RegisterClipboardFormatW = user32.func(
      'uint32_t __stdcall RegisterClipboardFormatW(str16 lpszFormat)'
    ) as (format: string) => number
    const IsClipboardFormatAvailable = user32.func(
      'int __stdcall IsClipboardFormatAvailable(uint32_t format)'
    ) as (formatId: number) => number

    const fmtExcludeMonitor = RegisterClipboardFormatW(EXCLUDE_MONITOR_FORMAT)
    const fmtViewerIgnore = RegisterClipboardFormatW(CLIPBOARD_VIEWER_IGNORE_FORMAT)
    const fmtClipboardHistory = RegisterClipboardFormatW(CLIPBOARD_HISTORY_FORMAT)

    return {
      hasExcludeMonitor: () =>
        fmtExcludeMonitor !== 0 && IsClipboardFormatAvailable(fmtExcludeMonitor) !== 0,
      hasViewerIgnore: () =>
        fmtViewerIgnore !== 0 && IsClipboardFormatAvailable(fmtViewerIgnore) !== 0,
      hasClipboardHistoryFlag: () =>
        fmtClipboardHistory !== 0 && IsClipboardFormatAvailable(fmtClipboardHistory) !== 0
    }
  } catch (err) {
    console.error('[ClipboardWatcher] Win32 format registration fallback to Electron API only:', err)
    return null
  }
}

function normalizeLineEndings(text: string): string {
  return text.replace(/\r\n/g, '\n')
}

export interface ClipboardWatcherOptions {
  clipsRepo: ClipsRepository
  vault: CryptoVault
  initialPaused: boolean
  pollIntervalMs?: number
  onClipCaptured?: (clip: Clip) => void
}

export class ClipboardWatcher {
  private readonly clipsRepo: ClipsRepository
  private readonly vault: CryptoVault
  private readonly pollIntervalMs: number
  private readonly onClipCaptured?: (clip: Clip) => void
  private readonly win32Formats: Win32ClipboardFormatChecker | null
  private readonly unsubscribeVault: () => void

  private timer: NodeJS.Timeout | null = null
  private isPolling = false
  private paused: boolean
  private wasVaultUnlocked: boolean
  private baselineReady = false
  private lastObservedText = ''
  private lastSelfWrittenText: string | null = null

  constructor(options: ClipboardWatcherOptions) {
    this.clipsRepo = options.clipsRepo
    this.vault = options.vault
    this.paused = options.initialPaused
    this.pollIntervalMs = options.pollIntervalMs ?? DEFAULT_POLL_INTERVAL_MS
    this.onClipCaptured = options.onClipCaptured
    this.win32Formats = createWin32ClipboardFormatChecker()
    this.wasVaultUnlocked = this.vault.isUnlocked()

    this.unsubscribeVault = this.vault.onStateChanged((status) => {
      if (!status.isUnlocked) {
        // Wipe any in-memory plaintext baseline when the vault locks
        this.lastObservedText = ''
        this.lastSelfWrittenText = null
        this.baselineReady = false
      } else if (!this.wasVaultUnlocked && status.isUnlocked) {
        // Refresh baseline on unlock so items copied while locked are never retroactively captured
        this.baselineReady = false
        void this.refreshBaseline()
      }
      this.wasVaultUnlocked = status.isUnlocked
    })
  }

  start(): void {
    if (this.timer) {
      return
    }

    if (!this.paused && this.vault.isUnlocked()) {
      void this.refreshBaseline()
    }

    this.timer = setInterval(() => {
      void this.pollOnce()
    }, this.pollIntervalMs)
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer)
      this.timer = null
    }
    this.unsubscribeVault()
    this.lastObservedText = ''
    this.lastSelfWrittenText = null
    this.baselineReady = false
  }

  isPaused(): boolean {
    return this.paused
  }

  /**
   * Updates the pause state. When resuming from paused -> active, refreshes the in-memory
   * clipboard baseline so anything copied while paused remains private.
   */
  setPaused(nextPaused: boolean): void {
    const wasPaused = this.paused
    this.paused = nextPaused

    if (wasPaused && !nextPaused && this.vault.isUnlocked()) {
      this.baselineReady = false
      void this.refreshBaseline()
    } else if (nextPaused) {
      this.lastObservedText = ''
      this.baselineReady = false
    }
  }

  /**
   * Snapshots the current OS clipboard text as already-seen without saving it.
   */
  async refreshBaseline(): Promise<void> {
    this.lastObservedText = await this.safeReadText()
    this.lastSelfWrittenText = null
    this.baselineReady = true
  }

  /**
   * Writes text to the OS clipboard on behalf of CLipp while arming the self-write
   * guard so the background watcher never re-captures CLipp's own copy operations.
   */
  async writeFromClipp(text: string): Promise<void> {
    this.lastSelfWrittenText = text
    this.lastObservedText = text
    this.baselineReady = true
    try {
      await clipboard.writeText(text)
    } catch (err) {
      console.error('[ClipboardWatcher] Failed to write text to clipboard:', err)
    }
  }

  private async safeReadText(): Promise<string> {
    try {
      return await clipboard.readText()
    } catch {
      return ''
    }
  }

  /**
   * Patch #1 (Password Manager Protection):
   * Checks Windows clipboard formats (`ExcludeClipboardContentFromMonitorProcessing`,
   * `CanIncludeInClipboardHistory`, `Clipboard Viewer Ignore`) via both native Win32
   * `IsClipboardFormatAvailable` and Electron's `electron application/osclipboard` MIME queries.
   * If any confidential marker is present, returns `true` so secrets/passwords are never stored.
   */
  private async hasProtectedClipboardFormat(): Promise<boolean> {
    try {
      if (this.win32Formats) {
        if (this.win32Formats.hasExcludeMonitor() || this.win32Formats.hasViewerIgnore()) {
          return true
        }
      }

      const [hasExcludeMime, hasIgnoreMime, hasHistoryMime] = await Promise.all([
        clipboard.has(MIME_EXCLUDE_MONITOR),
        clipboard.has(MIME_VIEWER_IGNORE),
        clipboard.has(MIME_CLIPBOARD_HISTORY)
      ])

      if (hasExcludeMime || hasIgnoreMime) {
        return true
      }

      const hasHistoryWin32 = this.win32Formats?.hasClipboardHistoryFlag() ?? false
      if (hasHistoryMime || hasHistoryWin32) {
        // Inspect the 32-bit DWORD payload of CanIncludeInClipboardHistory (0 = disallow).
        // Skip unless an explicit 4-byte non-zero DWORD is readable.
        const items = await clipboard.read()
        for (const item of items) {
          if (item.types.includes(MIME_CLIPBOARD_HISTORY)) {
            const payload = await item.getType(MIME_CLIPBOARD_HISTORY)
            if (!(payload instanceof Blob)) {
              return true
            }
            const buf = Buffer.from(await payload.arrayBuffer())
            if (buf.length < 4 || buf.readUInt32LE(0) === 0) {
              return true
            }
            return false
          }
        }
        return true
      }
    } catch (err) {
      console.error('[ClipboardWatcher] Error checking clipboard formats; skipping capture:', err)
      return true
    }

    return false
  }

  private async pollOnce(): Promise<void> {
    if (this.isPolling) {
      return
    }

    // Never read or capture while capture is paused or the cryptographic vault is locked
    if (this.paused || !this.vault.isUnlocked()) {
      return
    }

    this.isPolling = true
    try {
      if (!this.baselineReady) {
        await this.refreshBaseline()
        return
      }

      const rawText = await this.safeReadText()

      // Re-verify state after async clipboard read in case vault locked mid-poll
      if (this.paused || !this.vault.isUnlocked()) {
        return
      }

      // Fast O(1) in-memory diffing when clipboard is idle
      if (rawText === this.lastObservedText) {
        return
      }
      this.lastObservedText = rawText

      // Self-write infinite-loop guard (handles Windows LF <-> CRLF clipboard normalization)
      if (this.lastSelfWrittenText !== null) {
        if (
          rawText === this.lastSelfWrittenText ||
          normalizeLineEndings(rawText) === normalizeLineEndings(this.lastSelfWrittenText)
        ) {
          return
        }
        this.lastSelfWrittenText = null
      }

      // Reject empty/whitespace-only and oversized (> 1,048,576 chars) copies early
      const validText = validateClipContent(rawText)
      if (validText === null) {
        return
      }

      // Patch #1: Skip items flagged by password managers or confidential clipboard markers
      if (await this.hasProtectedClipboardFormat()) {
        return
      }

      const savedClip = this.clipsRepo.captureClip(validText)
      if (savedClip && this.onClipCaptured) {
        try {
          this.onClipCaptured(savedClip)
        } catch (err) {
          console.error('[ClipboardWatcher] onClipCaptured callback error:', err)
        }
      }
    } finally {
      this.isPolling = false
    }
  }
}
