import type { Database as BetterSqlite3Database, Statement } from 'better-sqlite3'
import {
  AUTO_LOCK_MINUTES_OPTIONS,
  MAX_QUICK_SELECT_SLOT,
  MIN_QUICK_SELECT_SLOT,
  QUICK_SELECT_STYLE_OPTIONS,
  RETENTION_DAYS_OPTIONS,
  THEME_OPTIONS,
  type AppSettings,
  type AppTheme,
  type AutoLockMinutes,
  type QuickSelectStyle,
  type RetentionDays,
  type SettingKey,
  type SettingsUpdatePayload,
  type WidgetPosition
} from '../../shared/types'
import {
  ValidationError,
  validateSettingsUpdate,
  validateWidgetPosition
} from '../../shared/validators'

interface SettingRow {
  key: string
  value: string
}

export interface StoredVaultCredentials {
  saltHex: string
  verifierHex: string
}

const VALID_RETENTION_SET = new Set<number>(RETENTION_DAYS_OPTIONS)
const VALID_THEME_SET = new Set<string>(THEME_OPTIONS)
const VALID_AUTO_LOCK_SET = new Set<number>(AUTO_LOCK_MINUTES_OPTIONS)
const VALID_QUICK_SELECT_STYLE_SET = new Set<string>(QUICK_SELECT_STYLE_OPTIONS)
const HEX_32_REGEX = /^[0-9a-f]{32}$/i
const HEX_64_REGEX = /^[0-9a-f]{64}$/i

const DEFAULT_WIDGET_POSITION: WidgetPosition = Object.freeze({
  edge: 'right',
  yRatio: 0.5,
  displayId: null
})

const DEFAULT_SETTINGS: AppSettings = Object.freeze({
  retentionDays: 7,
  pauseCapture: false,
  hideOnFullscreen: true,
  autoPasteOnSelect: false,
  theme: 'light',
  launchAtLogin: true,
  autoLockMinutes: 0,
  lockOnSleep: true,
  quickSelectStyle: 'direct',
  quickSelectMin: 1,
  quickSelectMax: 9,
  widgetPosition: DEFAULT_WIDGET_POSITION
})

function parseRetentionDays(raw: string | undefined): RetentionDays {
  const parsed = Number(raw)
  if (Number.isInteger(parsed) && VALID_RETENTION_SET.has(parsed)) {
    return parsed as RetentionDays
  }
  return DEFAULT_SETTINGS.retentionDays
}

function parseBoolean(raw: string | undefined, fallback: boolean): boolean {
  if (raw === 'true') return true
  if (raw === 'false') return false
  return fallback
}

function parseTheme(raw: string | undefined): AppTheme {
  if (raw && VALID_THEME_SET.has(raw)) {
    return raw as AppTheme
  }
  return DEFAULT_SETTINGS.theme
}

function parseAutoLockMinutes(raw: string | undefined): AutoLockMinutes {
  const parsed = Number(raw)
  if (Number.isInteger(parsed) && VALID_AUTO_LOCK_SET.has(parsed)) {
    return parsed as AutoLockMinutes
  }
  return DEFAULT_SETTINGS.autoLockMinutes
}

function parseQuickSelectStyle(raw: string | undefined): QuickSelectStyle {
  if (raw && VALID_QUICK_SELECT_STYLE_SET.has(raw)) {
    return raw as QuickSelectStyle
  }
  return DEFAULT_SETTINGS.quickSelectStyle
}

function parseQuickSelectSlot(raw: string | undefined, fallback: number): number {
  const parsed = Number(raw)
  if (
    Number.isSafeInteger(parsed) &&
    parsed >= MIN_QUICK_SELECT_SLOT &&
    parsed <= MAX_QUICK_SELECT_SLOT
  ) {
    return parsed
  }
  return fallback
}

function parseWidgetPosition(raw: string | undefined): WidgetPosition {
  if (!raw) {
    return { ...DEFAULT_WIDGET_POSITION }
  }
  try {
    const parsed: unknown = JSON.parse(raw)
    return validateWidgetPosition(parsed)
  } catch {
    return { ...DEFAULT_WIDGET_POSITION }
  }
}

export class SettingsRepository {
  private readonly db: BetterSqlite3Database
  private readonly stmtGetAll: Statement<[], SettingRow>
  private readonly stmtGetByKey: Statement<{ key: SettingKey }, SettingRow>
  private readonly stmtUpsert: Statement<{ key: SettingKey; value: string; updatedAt: number }>
  private readonly stmtDeleteVaultCreds: Statement<[]>

  constructor(db: BetterSqlite3Database) {
    this.db = db

    this.stmtGetAll = db.prepare<[], SettingRow>(`
      SELECT key, value
      FROM settings
      WHERE key NOT IN ('vault_salt', 'vault_verifier')
    `)

    this.stmtGetByKey = db.prepare<{ key: SettingKey }, SettingRow>(`
      SELECT key, value
      FROM settings
      WHERE key = @key
    `)

    this.stmtUpsert = db.prepare<{ key: SettingKey; value: string; updatedAt: number }>(`
      INSERT INTO settings (key, value, updated_at)
      VALUES (@key, @value, @updatedAt)
      ON CONFLICT(key) DO UPDATE SET
        value = excluded.value,
        updated_at = excluded.updated_at
    `)

    this.stmtDeleteVaultCreds = db.prepare<[]>(`
      DELETE FROM settings
      WHERE key IN ('vault_salt', 'vault_verifier')
    `)
  }

  getAllSettings(): AppSettings {
    const rows = this.stmtGetAll.all()
    const map = new Map<string, string>()
    for (const row of rows) {
      map.set(row.key, row.value)
    }

    let quickSelectMin = parseQuickSelectSlot(
      map.get('quick_select_min'),
      DEFAULT_SETTINGS.quickSelectMin
    )
    let quickSelectMax = parseQuickSelectSlot(
      map.get('quick_select_max'),
      DEFAULT_SETTINGS.quickSelectMax
    )
    if (quickSelectMin > quickSelectMax) {
      quickSelectMin = DEFAULT_SETTINGS.quickSelectMin
      quickSelectMax = DEFAULT_SETTINGS.quickSelectMax
    }

    return {
      retentionDays: parseRetentionDays(map.get('retention_days')),
      pauseCapture: parseBoolean(map.get('pause_capture'), DEFAULT_SETTINGS.pauseCapture),
      hideOnFullscreen: parseBoolean(
        map.get('hide_on_fullscreen'),
        DEFAULT_SETTINGS.hideOnFullscreen
      ),
      autoPasteOnSelect: parseBoolean(
        map.get('auto_paste_on_select'),
        DEFAULT_SETTINGS.autoPasteOnSelect
      ),
      theme: parseTheme(map.get('theme')),
      launchAtLogin: parseBoolean(map.get('launch_at_login'), DEFAULT_SETTINGS.launchAtLogin),
      autoLockMinutes: parseAutoLockMinutes(map.get('auto_lock_minutes')),
      lockOnSleep: parseBoolean(map.get('lock_on_sleep'), DEFAULT_SETTINGS.lockOnSleep),
      quickSelectStyle: parseQuickSelectStyle(map.get('quick_select_style')),
      quickSelectMin,
      quickSelectMax,
      widgetPosition: parseWidgetPosition(map.get('widget_position'))
    }
  }

  updateSetting(rawPayload: SettingsUpdatePayload): AppSettings {
    const validated = validateSettingsUpdate(rawPayload)
    const current = this.getAllSettings()

    if (validated.key === 'quick_select_min' && validated.value > current.quickSelectMax) {
      throw new ValidationError(
        `Quick-select minimum (${validated.value}) cannot exceed maximum (${current.quickSelectMax}).`
      )
    }
    if (validated.key === 'quick_select_max' && validated.value < current.quickSelectMin) {
      throw new ValidationError(
        `Quick-select maximum (${validated.value}) cannot be less than minimum (${current.quickSelectMin}).`
      )
    }

    const serializedValue = String(validated.value)

    try {
      this.stmtUpsert.run({
        key: validated.key,
        value: serializedValue,
        updatedAt: Date.now()
      })
    } catch (err) {
      console.error(`[SettingsRepository] Failed to update setting "${validated.key}":`, err)
    }

    return this.getAllSettings()
  }

  saveWidgetPosition(rawPosition: WidgetPosition): boolean {
    const validated = validateWidgetPosition(rawPosition)
    const serialized = JSON.stringify(validated)
    if (serialized.length > 512) {
      console.warn('[SettingsRepository] Widget position payload exceeded 512 chars; skipping.')
      return false
    }

    try {
      this.stmtUpsert.run({
        key: 'widget_position',
        value: serialized,
        updatedAt: Date.now()
      })
      return true
    } catch (err) {
      console.error('[SettingsRepository] Failed to save widget position:', err)
      return false
    }
  }

  /**
   * Internal main-process-only vault metadata accessors.
   * Never exposed through `getAllSettings()`.
   */
  getVaultCredentials(): StoredVaultCredentials | null {
    const saltRow = this.stmtGetByKey.get({ key: 'vault_salt' })
    const verifierRow = this.stmtGetByKey.get({ key: 'vault_verifier' })

    if (!saltRow || !verifierRow) {
      return null
    }
    if (!HEX_32_REGEX.test(saltRow.value) || !HEX_64_REGEX.test(verifierRow.value)) {
      return null
    }

    return {
      saltHex: saltRow.value.toLowerCase(),
      verifierHex: verifierRow.value.toLowerCase()
    }
  }

  setVaultCredentials(saltHex: string, verifierHex: string): void {
    if (!HEX_32_REGEX.test(saltHex) || !HEX_64_REGEX.test(verifierHex)) {
      throw new Error('Invalid vault salt or verifier hex format.')
    }

    const writeTx = this.db.transaction(() => {
      this.writeVaultCredentialsInCurrentTx(saltHex, verifierHex)
    })

    writeTx()
  }

  /**
   * Writes vault_salt and vault_verifier using the caller's active SQLite transaction
   * (used by atomic `CryptoVault.changePassword`).
   */
  writeVaultCredentialsInCurrentTx(saltHex: string, verifierHex: string): void {
    if (!HEX_32_REGEX.test(saltHex) || !HEX_64_REGEX.test(verifierHex)) {
      throw new Error('Invalid vault salt or verifier hex format.')
    }
    const now = Date.now()
    this.stmtUpsert.run({
      key: 'vault_salt',
      value: saltHex.toLowerCase(),
      updatedAt: now
    })
    this.stmtUpsert.run({
      key: 'vault_verifier',
      value: verifierHex.toLowerCase(),
      updatedAt: now
    })
  }

  clearVaultCredentials(): void {
    this.stmtDeleteVaultCreds.run()
  }
}
