import { powerMonitor } from 'electron'
import type { SettingsRepository } from '../db/settings.repo'
import type { CryptoVault } from '../security/crypto-vault'

const IDLE_POLL_INTERVAL_MS = 30_000

export type AutoLockReason = 'lock-screen' | 'suspend' | 'idle'

export interface AutoLockServiceOptions {
  vault: CryptoVault
  settingsRepo: SettingsRepository
  onAutoLocked: (reason: AutoLockReason) => void
  idlePollIntervalMs?: number
}

export class AutoLockService {
  private readonly vault: CryptoVault
  private readonly settingsRepo: SettingsRepository
  private readonly onAutoLocked: (reason: AutoLockReason) => void
  private readonly idlePollIntervalMs: number

  private idleTimer: NodeJS.Timeout | null = null
  private started = false

  private readonly handleLockScreen = (): void => {
    this.handleSleepOrScreenLock('lock-screen')
  }

  private readonly handleSuspend = (): void => {
    this.handleSleepOrScreenLock('suspend')
  }

  constructor(options: AutoLockServiceOptions) {
    this.vault = options.vault
    this.settingsRepo = options.settingsRepo
    this.onAutoLocked = options.onAutoLocked
    this.idlePollIntervalMs = options.idlePollIntervalMs ?? IDLE_POLL_INTERVAL_MS
  }

  start(): void {
    if (this.started) {
      return
    }
    this.started = true

    powerMonitor.on('lock-screen', this.handleLockScreen)
    powerMonitor.on('suspend', this.handleSuspend)

    this.idleTimer = setInterval(() => {
      this.checkIdleTimeout()
    }, this.idlePollIntervalMs)
  }

  stop(): void {
    if (!this.started) {
      return
    }
    this.started = false

    powerMonitor.removeListener('lock-screen', this.handleLockScreen)
    powerMonitor.removeListener('suspend', this.handleSuspend)

    if (this.idleTimer) {
      clearInterval(this.idleTimer)
      this.idleTimer = null
    }
  }

  private handleSleepOrScreenLock(reason: 'lock-screen' | 'suspend'): void {
    if (!this.vault.isUnlocked()) {
      return
    }

    try {
      const { lockOnSleep } = this.settingsRepo.getAllSettings()
      if (!lockOnSleep) {
        return
      }
      this.vault.lock()
      this.onAutoLocked(reason)
    } catch (err) {
      console.error(`[AutoLockService] Failed to lock vault on ${reason}:`, err)
    }
  }

  private checkIdleTimeout(): void {
    if (!this.vault.isUnlocked()) {
      return
    }

    try {
      const { autoLockMinutes } = this.settingsRepo.getAllSettings()
      if (autoLockMinutes <= 0) {
        return
      }

      const idleSeconds = powerMonitor.getSystemIdleTime()
      if (idleSeconds >= autoLockMinutes * 60) {
        this.vault.lock()
        this.onAutoLocked('idle')
      }
    } catch (err) {
      console.error('[AutoLockService] Idle check failed:', err)
    }
  }
}
