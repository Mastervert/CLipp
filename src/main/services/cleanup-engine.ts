import type { ClipsRepository } from '../db/clips.repo'
import type { SettingsRepository } from '../db/settings.repo'

const HOURLY_INTERVAL_MS = 60 * 60 * 1_000

export interface CleanupEngineOptions {
  clipsRepo: ClipsRepository
  settingsRepo: SettingsRepository
  intervalMs?: number
  onClipsCleaned?: (deletedCount: number) => void
}

export class CleanupEngine {
  private readonly clipsRepo: ClipsRepository
  private readonly settingsRepo: SettingsRepository
  private readonly intervalMs: number
  private readonly onClipsCleaned?: (deletedCount: number) => void

  private timer: NodeJS.Timeout | null = null

  constructor(options: CleanupEngineOptions) {
    this.clipsRepo = options.clipsRepo
    this.settingsRepo = options.settingsRepo
    this.intervalMs = options.intervalMs ?? HOURLY_INTERVAL_MS
    this.onClipsCleaned = options.onClipsCleaned
  }

  /**
   * Executes an immediate startup purge of expired unpinned clips and schedules
   * periodic hourly cleanup. Works safely even while the vault is locked because
   * `is_pinned` and `updated_at` are unencrypted metadata columns.
   */
  start(): void {
    if (this.timer) {
      return
    }

    this.runNow()

    this.timer = setInterval(() => {
      this.runNow()
    }, this.intervalMs)
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer)
      this.timer = null
    }
  }

  /**
   * Immediately deletes unpinned clips older than the user's `retention_days` setting.
   * Pinned clips (`is_pinned = 1`) are never deleted.
   */
  runNow(): number {
    try {
      const { retentionDays } = this.settingsRepo.getAllSettings()
      const deletedCount = this.clipsRepo.purgeExpiredUnpinned(retentionDays)

      if (deletedCount > 0 && this.onClipsCleaned) {
        this.onClipsCleaned(deletedCount)
      }

      return deletedCount
    } catch (err) {
      console.error('[CleanupEngine] Cleanup run failed:', err)
      return 0
    }
  }
}
