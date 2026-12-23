import React, { useEffect, useRef, useState } from 'react'
import { MIN_MASTER_PASSWORD_LENGTH, type VaultStatus } from '../../../shared/types'
import clippLogoUrl from '../../../../assets/icon.png'

interface VaultGateProps {
  status: VaultStatus
  focusSignal: number
  onVaultStatusChange: (nextStatus: VaultStatus) => void
}

function EyeIcon({ visible }: { visible: boolean }): React.JSX.Element {
  return visible ? (
    <svg viewBox="0 0 20 20" fill="none" className="w-4 h-4">
      <path
        d="M3.28 3.28a.75.75 0 0 1 1.06 0l12.38 12.38a.75.75 0 1 1-1.06 1.06l-2.02-2.02A8.93 8.93 0 0 1 10 15.5c-4.25 0-7.55-3.03-8.65-5.13a.82.82 0 0 1 0-.74 12.2 12.2 0 0 1 2.97-3.65L3.28 4.34a.75.75 0 0 1 0-1.06Z"
        fill="currentColor"
      />
      <path
        d="M7.53 5.41A8.8 8.8 0 0 1 10 4.5c4.25 0 7.55 3.03 8.65 5.13a.82.82 0 0 1 0 .74 12.2 12.2 0 0 1-2.18 2.95l-2.2-2.2a3.25 3.25 0 0 0-4.39-4.39L7.53 5.41Z"
        fill="currentColor"
      />
    </svg>
  ) : (
    <svg viewBox="0 0 20 20" fill="none" className="w-4 h-4">
      <path
        d="M10 4.5c-4.25 0-7.55 3.03-8.65 5.13a.82.82 0 0 0 0 .74C2.45 12.47 5.75 15.5 10 15.5s7.55-3.03 8.65-5.13a.82.82 0 0 0 0-.74C17.55 7.53 14.25 4.5 10 4.5Zm0 8.5a3 3 0 1 1 0-6 3 3 0 0 1 0 6Z"
        fill="currentColor"
      />
      <circle cx="10" cy="10" r="1.5" fill="currentColor" />
    </svg>
  )
}

export function VaultGate({
  status,
  focusSignal,
  onVaultStatusChange
}: VaultGateProps): React.JSX.Element {
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [retryRemainingMs, setRetryRemainingMs] = useState<number>(status.retryAfterMs)
  const [confirmResetOpen, setConfirmResetOpen] = useState(false)

  const passwordInputRef = useRef<HTMLInputElement | null>(null)
  const isSetupMode = !status.isInitialized

  useEffect(() => {
    setRetryRemainingMs(status.retryAfterMs)
  }, [status.retryAfterMs])

  useEffect(() => {
    if (retryRemainingMs <= 0) {
      return
    }
    const tick = window.setInterval(() => {
      setRetryRemainingMs((prev) => Math.max(0, prev - 250))
    }, 250)
    return () => window.clearInterval(tick)
  }, [retryRemainingMs > 0])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      passwordInputRef.current?.focus()
    }, 15)
    return () => window.clearTimeout(timer)
  }, [isSetupMode, focusSignal, confirmResetOpen])

  const clearPasswordState = (): void => {
    setPassword('')
    setConfirmPassword('')
    setShowPassword(false)
  }

  const handleSetupSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault()
    if (submitting) return

    if (password.length < MIN_MASTER_PASSWORD_LENGTH) {
      setErrorMessage(`Password must be at least ${MIN_MASTER_PASSWORD_LENGTH} characters.`)
      return
    }
    if (password !== confirmPassword) {
      setErrorMessage('Passwords do not match.')
      return
    }

    setSubmitting(true)
    setErrorMessage(null)

    try {
      const nextStatus = await window.clipp.setupVault(password)
      clearPasswordState()
      onVaultStatusChange(nextStatus)
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to create master password.'
      setErrorMessage(msg.replace(/^Error invoking remote method '[^']+': Error: /, ''))
    } finally {
      setSubmitting(false)
    }
  }

  const handleUnlockSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault()
    if (submitting || retryRemainingMs > 0) return

    if (password.length < MIN_MASTER_PASSWORD_LENGTH) {
      setErrorMessage(`Password must be at least ${MIN_MASTER_PASSWORD_LENGTH} characters.`)
      return
    }

    setSubmitting(true)
    setErrorMessage(null)

    try {
      const result = await window.clipp.unlockVault(password)
      onVaultStatusChange(result.status)
      setRetryRemainingMs(result.status.retryAfterMs)

      if (result.unlocked) {
        clearPasswordState()
      } else {
        setErrorMessage(result.error ?? 'Incorrect master password.')
        passwordInputRef.current?.focus()
        passwordInputRef.current?.select()
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to unlock vault.'
      setErrorMessage(msg.replace(/^Error invoking remote method '[^']+': Error: /, ''))
    } finally {
      setSubmitting(false)
    }
  }

  const handleConfirmReset = async (): Promise<void> => {
    if (submitting) return
    setSubmitting(true)
    setErrorMessage(null)
    try {
      const nextStatus = await window.clipp.resetVault()
      clearPasswordState()
      setConfirmResetOpen(false)
      setRetryRemainingMs(0)
      onVaultStatusChange(nextStatus)
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to reset vault.'
      setErrorMessage(msg.replace(/^Error invoking remote method '[^']+': Error: /, ''))
    } finally {
      setSubmitting(false)
    }
  }

  const countdownSeconds = Math.ceil(retryRemainingMs / 1000)

  return (
    <div className="flex flex-col h-full justify-between px-6 py-6 bg-gradient-to-b from-[#F4F8FF] via-[#F8FBFF] to-white dark:from-slate-900 dark:via-slate-900 dark:to-slate-950">
      {/* Header / Brand */}
      <div className="flex flex-col items-center text-center mt-2">
        <div className="w-16 h-16 rounded-2xl bg-[#E6F0FF] dark:bg-blue-950/70 border border-[#CFE0FF] dark:border-blue-800/60 flex items-center justify-center shadow-sm mb-3">
          <img
            src={clippLogoUrl}
            alt="CLipp"
            draggable={false}
            className="w-11 h-11 object-contain select-none"
          />
        </div>

        <h1 className="text-lg font-semibold text-slate-900 dark:text-slate-100 tracking-tight">
          {isSetupMode ? 'Welcome to CLipp' : 'Unlock CLipp'}
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-[260px] leading-relaxed">
          {isSetupMode
            ? 'Set a master password to protect your clipboard history on this device.'
            : 'Enter your master password to decrypt and access your clips.'}
        </p>
      </div>

      {/* Form or Reset Confirmation */}
      {confirmResetOpen ? (
        <div className="my-auto rounded-2xl bg-rose-50/90 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800/70 p-4 space-y-3">
          <div className="flex items-start gap-2.5">
            <span className="mt-0.5 flex-shrink-0 w-5 h-5 rounded-full bg-rose-100 dark:bg-rose-900/70 text-rose-600 dark:text-rose-300 flex items-center justify-center text-xs font-bold">
              !
            </span>
            <div>
              <h2 className="text-sm font-semibold text-rose-900 dark:text-rose-200">
                Reset Vault &amp; Clear Clips?
              </h2>
              <p className="text-xs text-rose-700 dark:text-rose-300/90 mt-1 leading-relaxed">
                Because CLipp encrypts clips locally with AES-256-GCM and never stores your
                password, resetting the vault will permanently delete all saved clips and folders so
                you can create a new password.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              disabled={submitting}
              onClick={() => setConfirmResetOpen(false)}
              className="flex-1 py-2 px-3 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleConfirmReset()}
              className="flex-1 py-2 px-3 rounded-xl text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 disabled:opacity-60 transition-colors"
            >
              {submitting ? 'Resetting...' : 'Reset Vault'}
            </button>
          </div>
        </div>
      ) : (
        <form
          onSubmit={(e) => void (isSetupMode ? handleSetupSubmit(e) : handleUnlockSubmit(e))}
          className="my-auto space-y-3"
        >
          <div className="space-y-1.5">
            <label
              htmlFor="clipp-master-pw"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              {isSetupMode ? 'Create Master Password' : 'Master Password'}
            </label>
            <div className="relative">
              <input
                id="clipp-master-pw"
                ref={passwordInputRef}
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value)
                  if (errorMessage) setErrorMessage(null)
                }}
                placeholder={isSetupMode ? 'At least 6 characters' : 'Enter master password'}
                autoComplete="off"
                spellCheck={false}
                disabled={submitting}
                className="w-full rounded-xl bg-white dark:bg-slate-800 border border-[#D4E2FA] dark:border-slate-700 pl-3.5 pr-10 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#4C82F7]/40 focus:border-[#4C82F7] transition-all"
              />
              <button
                type="button"
                tabIndex={-1}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
              >
                <EyeIcon visible={showPassword} />
              </button>
            </div>
          </div>

          {isSetupMode && (
            <div className="space-y-1.5">
              <label
                htmlFor="clipp-confirm-pw"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Confirm Password
              </label>
              <input
                id="clipp-confirm-pw"
                type={showPassword ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(e) => {
                  setConfirmPassword(e.target.value)
                  if (errorMessage) setErrorMessage(null)
                }}
                placeholder="Re-enter master password"
                autoComplete="off"
                spellCheck={false}
                disabled={submitting}
                className="w-full rounded-xl bg-white dark:bg-slate-800 border border-[#D4E2FA] dark:border-slate-700 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#4C82F7]/40 focus:border-[#4C82F7] transition-all"
              />
            </div>
          )}

          {errorMessage && (
            <div
              role="alert"
              className="rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800/70 px-3 py-2 text-xs text-rose-700 dark:text-rose-300 flex items-center justify-between gap-2"
            >
              <span>{errorMessage}</span>
              {countdownSeconds > 0 && (
                <span className="font-mono font-semibold text-rose-800 dark:text-rose-200 whitespace-nowrap">
                  {countdownSeconds}s
                </span>
              )}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || (!isSetupMode && retryRemainingMs > 0)}
            className="w-full py-2.5 px-4 rounded-xl text-sm font-semibold text-white bg-[#4C82F7] hover:bg-[#3A70E8] active:scale-[0.99] disabled:opacity-55 disabled:cursor-not-allowed shadow-[0_2px_10px_rgba(76,130,247,0.35)] transition-all"
          >
            {submitting
              ? isSetupMode
                ? 'Encrypting Vault...'
                : 'Unlocking...'
              : !isSetupMode && countdownSeconds > 0
                ? `Wait ${countdownSeconds}s`
                : isSetupMode
                  ? 'Create & Unlock'
                  : 'Unlock Vault'}
          </button>
        </form>
      )}

      {/* Footer note / Forgot password */}
      <div className="pt-2 border-t border-[#E6EFFC] dark:border-slate-800 text-center">
        {isSetupMode ? (
          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
            Clips are encrypted locally using{' '}
            <span className="font-semibold text-slate-700 dark:text-slate-200">AES-256-GCM</span>.
            Your password is never stored on disk.
          </p>
        ) : !confirmResetOpen ? (
          <button
            type="button"
            onClick={() => {
              setErrorMessage(null)
              setConfirmResetOpen(true)
            }}
            className="text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 transition-colors"
          >
            Forgot Password? Reset Vault
          </button>
        ) : (
          <p className="text-[11px] text-slate-400 dark:text-slate-500">
            Encrypted locally with AES-256-GCM
          </p>
        )}
      </div>
    </div>
  )
}
