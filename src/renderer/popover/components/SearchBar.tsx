import React from 'react'
import type { ResolvedTheme } from '../../utils/theme'

interface SearchBarProps {
  inputRef: React.RefObject<HTMLInputElement>
  search: string
  isPaused: boolean
  settingsOpen: boolean
  resolvedTheme: ResolvedTheme
  onSearchChange: (value: string) => void
  onToggleTheme: () => void
  onTogglePause: () => void
  onLockVault: () => void
  onToggleSettings: () => void
}

export function SearchBar({
  inputRef,
  search,
  isPaused,
  settingsOpen,
  resolvedTheme,
  onSearchChange,
  onToggleTheme,
  onTogglePause,
  onLockVault,
  onToggleSettings
}: SearchBarProps): React.JSX.Element {
  return (
    <div className="flex items-center gap-1.5 px-3 pt-3 pb-2">
      {/* Search Input */}
      <div className="relative flex-1 min-w-0">
        <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[#5B8BF5] dark:text-blue-400">
          <svg viewBox="0 0 20 20" fill="none" className="w-4 h-4">
            <circle cx="9" cy="9" r="5.5" stroke="currentColor" strokeWidth="1.8" />
            <path
              d="m13.2 13.2 3.3 3.3"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
          </svg>
        </span>

        <input
          ref={inputRef}
          type="text"
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Search clips..."
          aria-label="Search clips"
          spellCheck={false}
          className="w-full rounded-xl bg-white dark:bg-slate-800/90 border border-[#D7E4FB] dark:border-slate-700 pl-8 pr-6 py-2 text-[13px] text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#4C82F7]/35 focus:border-[#4C82F7] transition-all"
        />

        {search.length > 0 && (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => {
              onSearchChange('')
              inputRef.current?.focus()
            }}
            className="absolute right-1.5 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
          >
            <svg viewBox="0 0 16 16" fill="none" className="w-3.5 h-3.5">
              <path
                d="M4.5 4.5 11.5 11.5M11.5 4.5 4.5 11.5"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
              />
            </svg>
          </button>
        )}
      </div>

      {/* Sun / Moon Quick Theme Toggle */}
      <button
        type="button"
        onClick={onToggleTheme}
        title={resolvedTheme === 'dark' ? 'Switch to Light mode' : 'Switch to Dark mode'}
        aria-label={resolvedTheme === 'dark' ? 'Switch to Light mode' : 'Switch to Dark mode'}
        className="p-2 rounded-xl bg-white dark:bg-slate-800/90 border border-[#D7E4FB] dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-[#EAF1FF] dark:hover:bg-slate-700 hover:text-[#2563EB] dark:hover:text-amber-300 transition-colors"
      >
        {resolvedTheme === 'dark' ? (
          <svg viewBox="0 0 20 20" fill="none" className="w-4 h-4">
            <circle cx="10" cy="10" r="3.2" stroke="currentColor" strokeWidth="1.6" />
            <path
              d="M10 2.8v1.6M10 15.6v1.6M2.8 10h1.6M15.6 10h1.6M4.9 4.9l1.1 1.1M14 14l1.1 1.1M15.1 4.9 14 6M6 14l-1.1 1.1"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
          </svg>
        ) : (
          <svg viewBox="0 0 20 20" fill="none" className="w-4 h-4">
            <path
              d="M15.6 12.2A5.8 5.8 0 0 1 7.8 4.4a6 6 0 1 0 7.8 7.8Z"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        )}
      </button>

      {/* Pause / Resume Capture */}
      <button
        type="button"
        onClick={onTogglePause}
        title={isPaused ? 'Capture Paused — Click to resume' : 'Pause Capture'}
        aria-label={isPaused ? 'Resume clipboard capture' : 'Pause clipboard capture'}
        className={[
          'p-2 rounded-xl border transition-colors',
          isPaused
            ? 'bg-amber-100/90 dark:bg-amber-950/70 border-amber-300 dark:border-amber-700 text-amber-700 dark:text-amber-300 hover:bg-amber-200/80'
            : 'bg-white dark:bg-slate-800/90 border-[#D7E4FB] dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-[#EAF1FF] dark:hover:bg-slate-700 hover:text-[#2563EB] dark:hover:text-blue-400'
        ].join(' ')}
      >
        {isPaused ? (
          <svg viewBox="0 0 20 20" fill="none" className="w-4 h-4">
            <path d="M7 5.5v9l7.5-4.5L7 5.5Z" fill="currentColor" />
          </svg>
        ) : (
          <svg viewBox="0 0 20 20" fill="none" className="w-4 h-4">
            <rect x="5.5" y="4.5" width="3" height="11" rx="1" fill="currentColor" />
            <rect x="11.5" y="4.5" width="3" height="11" rx="1" fill="currentColor" />
          </svg>
        )}
      </button>

      {/* Lock Vault */}
      <button
        type="button"
        onClick={onLockVault}
        title="Lock Vault"
        aria-label="Lock Vault"
        className="p-2 rounded-xl bg-white dark:bg-slate-800/90 border border-[#D7E4FB] dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-rose-50 dark:hover:bg-rose-950/60 hover:border-rose-200 dark:hover:border-rose-800 hover:text-rose-600 dark:hover:text-rose-400 transition-colors"
      >
        <svg viewBox="0 0 20 20" fill="none" className="w-4 h-4">
          <rect
            x="4.5"
            y="9"
            width="11"
            height="7.5"
            rx="2"
            stroke="currentColor"
            strokeWidth="1.6"
          />
          <path
            d="M7 9V6.8a3 3 0 1 1 6 0V9"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </svg>
      </button>

      {/* Settings Gear */}
      <button
        type="button"
        onClick={onToggleSettings}
        title="Settings"
        aria-label="Open settings"
        className={[
          'p-2 rounded-xl border transition-colors',
          settingsOpen
            ? 'bg-[#DCE8FF] dark:bg-blue-900/60 border-[#AFC9FA] dark:border-blue-700 text-[#1D4ED8] dark:text-blue-300'
            : 'bg-white dark:bg-slate-800/90 border-[#D7E4FB] dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-[#EAF1FF] dark:hover:bg-slate-700 hover:text-[#2563EB] dark:hover:text-blue-400'
        ].join(' ')}
      >
        <svg viewBox="0 0 20 20" fill="none" className="w-4 h-4">
          <circle cx="10" cy="10" r="2.6" stroke="currentColor" strokeWidth="1.6" />
          <path
            d="M10 3.2v1.6M10 15.2v1.6M3.2 10h1.6M15.2 10h1.6M5.2 5.2l1.1 1.1M13.7 13.7l1.1 1.1M14.8 5.2l-1.1 1.1M6.3 13.7l-1.1 1.1"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </svg>
      </button>
    </div>
  )
}
