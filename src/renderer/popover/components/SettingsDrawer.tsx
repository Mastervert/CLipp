import React, { useEffect, useState } from 'react'
import {
  AUTO_LOCK_MINUTES_OPTIONS,
  MAX_QUICK_SELECT_SLOT,
  MIN_MASTER_PASSWORD_LENGTH,
  MIN_QUICK_SELECT_SLOT,
  QUICK_SELECT_STYLE_OPTIONS,
  RETENTION_DAYS_OPTIONS,
  THEME_OPTIONS,
  type AppSettings,
  type AppTheme,
  type AutoLockMinutes,
  type QuickSelectStyle,
  type RetentionDays,
  type SettingsUpdatePayload
} from '../../../shared/types'

interface SettingsDrawerProps {
  settings: AppSettings
  onClose: () => void
  onUpdateSetting: (payload: SettingsUpdatePayload) => Promise<void>
  onClearClips: (includePinned: boolean) => Promise<number>
}

interface ToggleRowProps {
  label: string
  description: string
  checked: boolean
  disabled: boolean
  onToggle: (next: boolean) => void
}

const THEME_LABELS: Record<AppTheme, string> = {
  light: 'Light',
  dark: 'Dark',
  system: 'System'
}

const AUTO_LOCK_LABELS: Record<AutoLockMinutes, string> = {
  0: 'Never',
  15: '15m',
  30: '30m',
  60: '1h'
}

const QUICK_SELECT_LABELS: Record<QuickSelectStyle, string> = {
  off: 'Off',
  direct: 'Direct',
  alt: 'Alt + #',
  ctrl: 'Ctrl + #'
}

function MaterialToggleRow({
  label,
  description,
  checked,
  disabled,
  onToggle
}: ToggleRowProps): React.JSX.Element {
  return (
    <div className="flex items-center justify-between gap-3 py-2">
      <div className="min-w-0">
        <p className="text-[13px] font-medium text-slate-800 dark:text-slate-100 leading-tight">
          {label}
        </p>
        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
          {description}
        </p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onToggle(!checked)}
        className={[
          'relative inline-flex h-6 w-11 flex-shrink-0 items-center rounded-full transition-colors duration-150 focus:outline-none disabled:opacity-50',
          checked ? 'bg-[#4C82F7]' : 'bg-slate-300/90 dark:bg-slate-600'
        ].join(' ')}
      >
        <span
          className={[
            'inline-block h-[18px] w-[18px] transform rounded-full bg-white shadow-sm transition-transform duration-150',
            checked ? 'translate-x-[22px]' : 'translate-x-[3px]'
          ].join(' ')}
        />
      </button>
    </div>
  )
}

export function SettingsDrawer({
  settings,
  onClose,
  onUpdateSetting,
  onClearClips
}: SettingsDrawerProps): React.JSX.Element {
  const [busy, setBusy] = useState(false)
  const [confirmClearOpen, setConfirmClearOpen] = useState(false)
  const [clearFeedback, setClearFeedback] = useState<string | null>(null)

  // Quick-select range local inputs
  const [minDraft, setMinDraft] = useState(String(settings.quickSelectMin))
  const [maxDraft, setMaxDraft] = useState(String(settings.quickSelectMax))

  // Change Master Password form state
  const [changePwOpen, setChangePwOpen] = useState(false)
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmNewPassword, setConfirmNewPassword] = useState('')
  const [pwSubmitting, setPwSubmitting] = useState(false)
  const [pwError, setPwError] = useState<string | null>(null)
  const [pwSuccess, setPwSuccess] = useState<string | null>(null)

  useEffect(() => {
    setMinDraft(String(settings.quickSelectMin))
    setMaxDraft(String(settings.quickSelectMax))
  }, [settings.quickSelectMin, settings.quickSelectMax])

  const handleUpdate = async (payload: SettingsUpdatePayload): Promise<void> => {
    setBusy(true)
    try {
      await onUpdateSetting(payload)
    } finally {
      setBusy(false)
    }
  }

  const commitQuickSelectMin = async (): Promise<void> => {
    const parsed = Number.parseInt(minDraft, 10)
    if (!Number.isFinite(parsed)) {
      setMinDraft(String(settings.quickSelectMin))
      return
    }
    const clampedMin = Math.min(MAX_QUICK_SELECT_SLOT, Math.max(MIN_QUICK_SELECT_SLOT, parsed))
    setBusy(true)
    try {
      if (clampedMin > settings.quickSelectMax) {
        await onUpdateSetting({ key: 'quick_select_max', value: clampedMin })
      }
      await onUpdateSetting({ key: 'quick_select_min', value: clampedMin })
    } finally {
      setBusy(false)
    }
  }

  const commitQuickSelectMax = async (): Promise<void> => {
    const parsed = Number.parseInt(maxDraft, 10)
    if (!Number.isFinite(parsed)) {
      setMaxDraft(String(settings.quickSelectMax))
      return
    }
    const clampedMax = Math.min(MAX_QUICK_SELECT_SLOT, Math.max(MIN_QUICK_SELECT_SLOT, parsed))
    setBusy(true)
    try {
      if (clampedMax < settings.quickSelectMin) {
        await onUpdateSetting({ key: 'quick_select_min', value: clampedMax })
      }
      await onUpdateSetting({ key: 'quick_select_max', value: clampedMax })
    } finally {
      setBusy(false)
    }
  }

  const handleClear = async (includePinned: boolean): Promise<void> => {
    setBusy(true)
    try {
      const removed = await onClearClips(includePinned)
      setConfirmClearOpen(false)
      setClearFeedback(
        removed === 0
          ? 'No clips to remove.'
          : `Removed ${removed} ${removed === 1 ? 'clip' : 'clips'}.`
      )
    } finally {
      setBusy(false)
    }
  }

  const clearPasswordFields = (): void => {
    setCurrentPassword('')
    setNewPassword('')
    setConfirmNewPassword('')
  }

  const handleChangePasswordSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault()
    if (pwSubmitting) return

    setPwError(null)
    setPwSuccess(null)

    if (currentPassword.length < MIN_MASTER_PASSWORD_LENGTH) {
      setPwError(`Current password must be at least ${MIN_MASTER_PASSWORD_LENGTH} characters.`)
      return
    }
    if (newPassword.length < MIN_MASTER_PASSWORD_LENGTH) {
      setPwError(`New password must be at least ${MIN_MASTER_PASSWORD_LENGTH} characters.`)
      return
    }
    if (newPassword !== confirmNewPassword) {
      setPwError('New passwords do not match.')
      return
    }

    setPwSubmitting(true)
    try {
      const result = await window.clipp.changePassword(currentPassword, newPassword)
      if (result.changed) {
        clearPasswordFields()
        setPwSuccess('Master password updated and all clips re-encrypted.')
      } else {
        setPwError(result.error ?? 'Failed to change master password.')
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to change master password.'
      setPwError(msg.replace(/^Error invoking remote method '[^']+': Error: /, ''))
    } finally {
      setPwSubmitting(false)
    }
  }

  return (
    <div className="flex-1 flex flex-col overflow-hidden bg-[#F7FAFF] dark:bg-slate-900">
      {/* Drawer Header */}
      <div className="flex items-center gap-2 px-3 py-2.5 border-b border-[#E3ECFC] dark:border-slate-800">
        <button
          type="button"
          onClick={onClose}
          aria-label="Back to clips"
          className="p-1.5 rounded-xl text-slate-600 dark:text-slate-300 hover:text-[#1D4ED8] dark:hover:text-blue-300 hover:bg-[#E8F0FE] dark:hover:bg-slate-800 transition-colors"
        >
          <svg viewBox="0 0 16 16" fill="none" className="w-4 h-4">
            <path
              d="M10 3.5 5.5 8 10 12.5"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
        <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-100">Settings</h2>
      </div>

      {/* Scrollable Settings Body */}
      <div className="flex-1 overflow-y-auto clipp-scroll px-4 py-3 space-y-3.5">
        {/* Appearance */}
        <section className="rounded-2xl bg-white dark:bg-slate-800/80 border border-[#E2ECFC] dark:border-slate-700/80 p-3.5">
          <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200 uppercase tracking-wide">
            Appearance
          </h3>
          <div className="grid grid-cols-3 gap-1.5 mt-2.5">
            {THEME_OPTIONS.map((themeOption) => {
              const active = settings.theme === themeOption
              return (
                <button
                  key={themeOption}
                  type="button"
                  disabled={busy}
                  onClick={() => void handleUpdate({ key: 'theme', value: themeOption })}
                  className={[
                    'py-1.5 rounded-xl text-xs font-semibold transition-all',
                    active
                      ? 'bg-[#4C82F7] text-white shadow-sm'
                      : 'bg-[#EDF3FF] dark:bg-slate-700/80 text-slate-700 dark:text-slate-200 hover:bg-[#DCE8FF] dark:hover:bg-slate-700'
                  ].join(' ')}
                >
                  {THEME_LABELS[themeOption]}
                </button>
              )
            })}
          </div>
        </section>

        {/* Startup & Behavior */}
        <section className="rounded-2xl bg-white dark:bg-slate-800/80 border border-[#E2ECFC] dark:border-slate-700/80 px-3.5 py-1.5 divide-y divide-[#EEF3FC] dark:divide-slate-700/70">
          <MaterialToggleRow
            label="Start with Windows"
            description="Launch CLipp automatically when you sign in."
            checked={settings.launchAtLogin}
            disabled={busy}
            onToggle={(value) => void handleUpdate({ key: 'launch_at_login', value })}
          />
          <MaterialToggleRow
            label="Pause Capture"
            description="Temporarily stop recording new clipboard items."
            checked={settings.pauseCapture}
            disabled={busy}
            onToggle={(value) => void handleUpdate({ key: 'pause_capture', value })}
          />
          <MaterialToggleRow
            label="Hide Icon in Fullscreen Apps"
            description="Automatically hide the floating button during games or videos."
            checked={settings.hideOnFullscreen}
            disabled={busy}
            onToggle={(value) => void handleUpdate({ key: 'hide_on_fullscreen', value })}
          />
          <MaterialToggleRow
            label="Auto-Paste on Select (Ctrl+V)"
            description="Return focus to your previous app and paste automatically."
            checked={settings.autoPasteOnSelect}
            disabled={busy}
            onToggle={(value) => void handleUpdate({ key: 'auto_paste_on_select', value })}
          />
        </section>

        {/* Quick-Number Paste */}
        <section className="rounded-2xl bg-white dark:bg-slate-800/80 border border-[#E2ECFC] dark:border-slate-700/80 p-3.5 space-y-2.5">
          <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200 uppercase tracking-wide">
            Quick-Number Paste
          </h3>

          <div className="grid grid-cols-4 gap-1.5">
            {QUICK_SELECT_STYLE_OPTIONS.map((styleOpt) => {
              const active = settings.quickSelectStyle === styleOpt
              return (
                <button
                  key={styleOpt}
                  type="button"
                  disabled={busy}
                  onClick={() => void handleUpdate({ key: 'quick_select_style', value: styleOpt })}
                  className={[
                    'py-1.5 rounded-xl text-[11px] font-semibold transition-all',
                    active
                      ? 'bg-[#4C82F7] text-white shadow-sm'
                      : 'bg-[#EDF3FF] dark:bg-slate-700/80 text-slate-700 dark:text-slate-200 hover:bg-[#DCE8FF] dark:hover:bg-slate-700'
                  ].join(' ')}
                >
                  {QUICK_SELECT_LABELS[styleOpt]}
                </button>
              )
            })}
          </div>

          {settings.quickSelectStyle !== 'off' && (
            <div className="flex items-center gap-3 pt-1">
              <label className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                <span>Min</span>
                <input
                  type="number"
                  min={MIN_QUICK_SELECT_SLOT}
                  max={MAX_QUICK_SELECT_SLOT}
                  value={minDraft}
                  disabled={busy}
                  onChange={(e) => setMinDraft(e.target.value)}
                  onBlur={() => void commitQuickSelectMin()}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      void commitQuickSelectMin()
                    }
                  }}
                  className="w-14 rounded-lg bg-[#F7FAFF] dark:bg-slate-900 border border-[#D4E2FA] dark:border-slate-700 px-2 py-1 text-xs text-center text-slate-800 dark:text-slate-100 focus:outline-none focus:border-[#4C82F7]"
                />
              </label>

              <label className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                <span>Max</span>
                <input
                  type="number"
                  min={MIN_QUICK_SELECT_SLOT}
                  max={MAX_QUICK_SELECT_SLOT}
                  value={maxDraft}
                  disabled={busy}
                  onChange={(e) => setMaxDraft(e.target.value)}
                  onBlur={() => void commitQuickSelectMax()}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      void commitQuickSelectMax()
                    }
                  }}
                  className="w-14 rounded-lg bg-[#F7FAFF] dark:bg-slate-900 border border-[#D4E2FA] dark:border-slate-700 px-2 py-1 text-xs text-center text-slate-800 dark:text-slate-100 focus:outline-none focus:border-[#4C82F7]"
                />
              </label>
            </div>
          )}
        </section>

        {/* Auto-Delete Retention */}
        <section className="rounded-2xl bg-white dark:bg-slate-800/80 border border-[#E2ECFC] dark:border-slate-700/80 p-3.5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200 uppercase tracking-wide">
              Auto-Delete Retention
            </h3>
            <span className="text-[11px] font-medium text-[#2563EB] dark:text-blue-400">
              {settings.retentionDays} {settings.retentionDays === 1 ? 'day' : 'days'}
            </span>
          </div>

          <div className="grid grid-cols-5 gap-1.5 mt-2.5">
            {RETENTION_DAYS_OPTIONS.map((days: RetentionDays) => {
              const active = settings.retentionDays === days
              return (
                <button
                  key={days}
                  type="button"
                  disabled={busy}
                  onClick={() => void handleUpdate({ key: 'retention_days', value: days })}
                  className={[
                    'py-1.5 rounded-xl text-xs font-semibold transition-all',
                    active
                      ? 'bg-[#4C82F7] text-white shadow-sm'
                      : 'bg-[#EDF3FF] dark:bg-slate-700/80 text-slate-700 dark:text-slate-200 hover:bg-[#DCE8FF] dark:hover:bg-slate-700'
                  ].join(' ')}
                >
                  {days}d
                </button>
              )
            })}
          </div>

          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-2">
            Unpinned clips older than this are permanently deleted. Pinned clips are never deleted.
          </p>
        </section>

        {/* Security & Auto-Lock */}
        <section className="rounded-2xl bg-white dark:bg-slate-800/80 border border-[#E2ECFC] dark:border-slate-700/80 p-3.5 space-y-3">
          <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200 uppercase tracking-wide">
            Security &amp; Auto-Lock
          </h3>

          <MaterialToggleRow
            label="Lock When PC Sleeps or Locks"
            description="Immediately clear encryption keys from memory on lock or sleep."
            checked={settings.lockOnSleep}
            disabled={busy}
            onToggle={(value) => void handleUpdate({ key: 'lock_on_sleep', value })}
          />

          <div className="space-y-1.5 pt-1 border-t border-[#EEF3FC] dark:border-slate-700/70">
            <p className="text-xs font-medium text-slate-700 dark:text-slate-200">
              Auto-Lock After Idle
            </p>
            <div className="grid grid-cols-4 gap-1.5">
              {AUTO_LOCK_MINUTES_OPTIONS.map((mins) => {
                const active = settings.autoLockMinutes === mins
                return (
                  <button
                    key={mins}
                    type="button"
                    disabled={busy}
                    onClick={() => void handleUpdate({ key: 'auto_lock_minutes', value: mins })}
                    className={[
                      'py-1.5 rounded-xl text-xs font-semibold transition-all',
                      active
                        ? 'bg-[#4C82F7] text-white shadow-sm'
                        : 'bg-[#EDF3FF] dark:bg-slate-700/80 text-slate-700 dark:text-slate-200 hover:bg-[#DCE8FF] dark:hover:bg-slate-700'
                    ].join(' ')}
                  >
                    {AUTO_LOCK_LABELS[mins]}
                  </button>
                )
              })}
            </div>
          </div>

          {/* Collapsible Change Master Password */}
          <div className="pt-2 border-t border-[#EEF3FC] dark:border-slate-700/70">
            <button
              type="button"
              onClick={() => {
                setChangePwOpen((prev) => !prev)
                setPwError(null)
                setPwSuccess(null)
              }}
              className="w-full flex items-center justify-between text-xs font-semibold text-[#2563EB] dark:text-blue-400 hover:underline"
            >
              <span>Change Master Password</span>
              <span>{changePwOpen ? '−' : '+'}</span>
            </button>

            {changePwOpen && (
              <form
                onSubmit={(e) => void handleChangePasswordSubmit(e)}
                className="mt-2.5 space-y-2"
              >
                <input
                  type="password"
                  value={currentPassword}
                  disabled={pwSubmitting}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Current master password"
                  autoComplete="off"
                  className="w-full rounded-xl bg-[#F7FAFF] dark:bg-slate-900 border border-[#D4E2FA] dark:border-slate-700 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-[#4C82F7]"
                />
                <input
                  type="password"
                  value={newPassword}
                  disabled={pwSubmitting}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="New master password (min 6 chars)"
                  autoComplete="off"
                  className="w-full rounded-xl bg-[#F7FAFF] dark:bg-slate-900 border border-[#D4E2FA] dark:border-slate-700 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-[#4C82F7]"
                />
                <input
                  type="password"
                  value={confirmNewPassword}
                  disabled={pwSubmitting}
                  onChange={(e) => setConfirmNewPassword(e.target.value)}
                  placeholder="Confirm new password"
                  autoComplete="off"
                  className="w-full rounded-xl bg-[#F7FAFF] dark:bg-slate-900 border border-[#D4E2FA] dark:border-slate-700 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-[#4C82F7]"
                />

                {pwError && (
                  <p className="text-[11px] text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800/70 rounded-lg px-2.5 py-1.5">
                    {pwError}
                  </p>
                )}

                {pwSuccess && (
                  <p className="text-[11px] text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/70 rounded-lg px-2.5 py-1.5">
                    {pwSuccess}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={pwSubmitting}
                  className="w-full py-2 px-3 rounded-xl text-xs font-semibold text-white bg-[#4C82F7] hover:bg-[#3A70E8] disabled:opacity-55 transition-colors"
                >
                  {pwSubmitting ? 'Re-encrypting Vault...' : 'Update Master Password'}
                </button>
              </form>
            )}
          </div>
        </section>

        {/* Clear History */}
        <section className="rounded-2xl bg-white dark:bg-slate-800/80 border border-[#E2ECFC] dark:border-slate-700/80 p-3.5 space-y-2.5">
          <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200 uppercase tracking-wide">
            Clear History
          </h3>

          {!confirmClearOpen ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setClearFeedback(null)
                setConfirmClearOpen(true)
              }}
              className="w-full py-2 px-3 rounded-xl text-xs font-semibold text-rose-600 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/50 hover:bg-rose-100 dark:hover:bg-rose-950/80 border border-rose-200/80 dark:border-rose-800/70 transition-colors"
            >
              Clear Clipboard History...
            </button>
          ) : (
            <div className="rounded-xl bg-rose-50/80 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/70 p-3 space-y-2.5">
              <p className="text-[11px] text-rose-800 dark:text-rose-200 leading-relaxed">
                Choose whether to keep your pinned clips or permanently erase everything.
              </p>
              <div className="flex flex-col gap-1.5">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleClear(false)}
                  className="w-full py-1.5 px-3 rounded-lg text-xs font-semibold text-rose-700 dark:text-rose-200 bg-white dark:bg-slate-800 border border-rose-200 dark:border-rose-800 hover:bg-rose-100/70 dark:hover:bg-slate-700 transition-colors"
                >
                  Clear Unpinned Clips
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleClear(true)}
                  className="w-full py-1.5 px-3 rounded-lg text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 transition-colors"
                >
                  Clear Everything (Including Pinned)
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setConfirmClearOpen(false)}
                  className="w-full py-1 px-3 rounded-lg text-[11px] font-medium text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 transition-colors"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {clearFeedback && (
            <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/70 rounded-lg px-2.5 py-1.5">
              {clearFeedback}
            </p>
          )}
        </section>
      </div>
    </div>
  )
}
