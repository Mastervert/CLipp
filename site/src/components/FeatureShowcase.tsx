import React, { useState } from 'react'
import { CpBubbleLogo } from './CpBubbleLogo'

const QUICK_MODES = [
  { id: 'direct', label: 'Direct', example: '1' },
  { id: 'alt', label: 'Alt + #', example: 'Alt + 1' },
  { id: 'ctrl', label: 'Ctrl + #', example: 'Ctrl + 1' }
] as const

const RETENTION_DAYS = [1, 3, 7, 14, 30] as const

export function FeatureShowcase(): React.JSX.Element {
  const [bubbleEdge, setBubbleEdge] = useState<'left' | 'right'>('right')
  const [quickMode, setQuickMode] = useState<(typeof QUICK_MODES)[number]['id']>('alt')
  const [retention, setRetention] = useState<(typeof RETENTION_DAYS)[number]>(7)
  const [expandedSnippet, setExpandedSnippet] = useState(false)

  const currentQuick = QUICK_MODES.find((m) => m.id === quickMode) ?? QUICK_MODES[1]

  return (
    <section id="features" className="scroll-mt-32 md:scroll-mt-20 max-w-6xl mx-auto px-4 sm:px-6 py-16">
      <div className="max-w-2xl mb-10">
        <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-ink">
          Designed for real Windows workflows
        </h2>
        <p className="mt-2 text-sm sm:text-base text-ink-secondary">
          Built specifically for text and links on Windows 10 &amp; 11 — fast to reach, calm to look
          at, and easy to tuck away.
        </p>
      </div>

      {/* Row 1: 2 asymmetric cards with interactive micro-demos */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Floating CP Bubble + Edge-Snap & Drag-Down-to-Hide Micro-Demo */}
        <article className="lg:col-span-7 rounded-3xl p-6 bg-surface border border-line-subtle shadow-[var(--shadow-card)] flex flex-col justify-between gap-5">
          <div>
            <h3 className="text-lg font-bold text-ink">
              A floating bubble that stays out of your way
            </h3>
            <p className="mt-1.5 text-sm text-ink-secondary leading-relaxed max-w-xl">
              Snap the CP bubble to your left or right screen edge. It never steals focus from what
              you&apos;re typing, hides automatically in fullscreen apps, and lets you drag down or
              right-click to tuck it into the system tray.
            </p>
          </div>

          {/* Interactive Edge-Snap & Dismiss-Zone Mini Stage */}
          <div className="rounded-2xl p-4 bg-surface-muted border border-line-subtle">
            <div className="flex items-center justify-between gap-2 mb-3">
              <span className="text-xs font-semibold text-ink-secondary">
                Screen edge snap preview
              </span>
              <div className="inline-flex rounded-xl bg-surface border border-line-subtle p-0.5">
                {(['left', 'right'] as const).map((side) => (
                  <button
                    key={side}
                    type="button"
                    aria-pressed={bubbleEdge === side}
                    onClick={() => setBubbleEdge(side)}
                    className={[
                      'min-h-[44px] sm:min-h-[34px] px-3.5 rounded-lg text-xs font-semibold capitalize transition-colors',
                      bubbleEdge === side
                        ? 'bg-accent text-ink-on-accent'
                        : 'text-ink-secondary hover:text-ink'
                    ].join(' ')}
                  >
                    {side}
                  </button>
                ))}
              </div>
            </div>

            <div className="relative h-28 rounded-xl bg-surface border border-line-strong overflow-hidden flex items-center px-3">
              {/* Subtle mock desktop lines */}
              <div className="w-1/2 mx-auto space-y-2 opacity-60 pointer-events-none" aria-hidden="true">
                <div className="h-2 w-3/4 rounded-full bg-surface-muted" />
                <div className="h-2 w-full rounded-full bg-surface-muted" />
                <div className="h-2 w-2/3 rounded-full bg-surface-muted" />
              </div>

              {/* Snapped CP Bubble */}
              <div
                className={[
                  'absolute top-1/2 -translate-y-1/2 transition-[left,right,transform] duration-300',
                  bubbleEdge === 'left' ? 'left-3' : 'right-3'
                ].join(' ')}
              >
                <CpBubbleLogo size={42} bounceTrigger={bubbleEdge === 'left' ? 1 : 2} />
              </div>

              {/* Drag-down dismiss zone hint */}
              <div className="absolute bottom-2 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-surface-muted border border-line-subtle text-[11px] font-medium text-ink-muted whitespace-nowrap">
                Drag down to hide to tray
              </div>
            </div>
          </div>
        </article>

        {/* Quick-Number Paste (1–99) Micro-Demo */}
        <article className="lg:col-span-5 rounded-3xl p-6 bg-surface border border-line-subtle shadow-[var(--shadow-card)] flex flex-col justify-between gap-5">
          <div>
            <h3 className="text-lg font-bold text-ink">Quick-Number Paste (1–99)</h3>
            <p className="mt-1.5 text-sm text-ink-secondary leading-relaxed">
              Pick the trigger style that fits your muscle memory — Direct digits, Alt + #, Ctrl + #,
              or turn it off completely.
            </p>
          </div>

          <div className="rounded-2xl p-4 bg-surface-muted border border-line-subtle space-y-3">
            <div className="flex flex-wrap gap-1.5">
              {QUICK_MODES.map((mode) => (
                <button
                  key={mode.id}
                  type="button"
                  aria-pressed={quickMode === mode.id}
                  onClick={() => setQuickMode(mode.id)}
                  className={[
                    'min-h-[44px] sm:min-h-[36px] px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-colors',
                    quickMode === mode.id
                      ? 'bg-accent text-ink-on-accent'
                      : 'bg-surface text-ink-secondary border border-line-subtle hover:border-line-strong'
                  ].join(' ')}
                >
                  {mode.label}
                </button>
              ))}
            </div>

            <div className="rounded-xl p-3 bg-surface border border-line-subtle flex items-center justify-between gap-3">
              <span className="text-xs text-ink-secondary">Press to paste clip #1:</span>
              <kbd className="px-3 py-1.5 rounded-lg bg-accent-soft text-accent-soft-ink font-mono text-xs font-bold border border-line-accent">
                {currentQuick.example}
              </kbd>
            </div>
          </div>
        </article>
      </div>

      {/* Row 2: 3 balanced visual cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5 mt-5">
        {/* Encrypted Folders & Full-Clip Expand Viewer */}
        <article className="rounded-3xl p-6 bg-surface border border-line-subtle shadow-[var(--shadow-card)] flex flex-col justify-between gap-4">
          <div>
            <h3 className="text-base font-bold text-ink">
              Folders, custom headings &amp; full-text viewer
            </h3>
            <p className="mt-1.5 text-sm text-ink-secondary leading-relaxed">
              Group clips into folders, rename any clip so it&apos;s easy to find, and expand long
              text into a clean scrollable viewer. Deleting a folder keeps your clips safe.
            </p>
          </div>

          <div className="rounded-2xl p-3.5 bg-surface-muted border border-line-subtle">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-ink">Meeting Notes</span>
              <button
                type="button"
                aria-expanded={expandedSnippet}
                onClick={() => setExpandedSnippet((v) => !v)}
                className="min-h-[44px] sm:min-h-[34px] px-3 py-1 rounded-lg bg-surface border border-line-subtle text-xs font-semibold text-accent hover:border-accent transition-colors"
              >
                {expandedSnippet ? 'Collapse' : 'Expand'}
              </button>
            </div>
            <p className="mt-1.5 text-xs text-ink-secondary leading-relaxed">
              {expandedSnippet
                ? 'Confirmed Q2 deliverables, updated launch checklist, and shared the link with design. Follow up Thursday at 10 AM.'
                : 'Confirmed Q2 deliverables, updated launch checklist…'}
            </p>
          </div>
        </article>

        {/* Auto-Delete Retention & Pinned Clips */}
        <article className="rounded-3xl p-6 bg-surface border border-line-subtle shadow-[var(--shadow-card)] flex flex-col justify-between gap-4">
          <div>
            <h3 className="text-base font-bold text-ink">
              Auto-cleanup that never touches pinned clips
            </h3>
            <p className="mt-1.5 text-sm text-ink-secondary leading-relaxed">
              Choose how long regular clips stick around (1 to 30 days) so old clutter cleans itself
              up automatically. Pinned items stay forever.
            </p>
          </div>

          <div className="rounded-2xl p-3.5 bg-surface-muted border border-line-subtle space-y-2.5">
            <div className="flex items-center gap-1.5 flex-wrap">
              {RETENTION_DAYS.map((days) => (
                <button
                  key={days}
                  type="button"
                  aria-pressed={retention === days}
                  onClick={() => setRetention(days)}
                  className={[
                    'min-h-[44px] sm:min-h-[34px] px-3 py-1 rounded-lg text-xs font-semibold transition-colors tabular-nums',
                    retention === days
                      ? 'bg-accent text-ink-on-accent'
                      : 'bg-surface text-ink-secondary border border-line-subtle hover:border-line-strong'
                  ].join(' ')}
                >
                  {days}d
                </button>
              ))}
            </div>
            <p className="text-xs text-ink-muted">
              Unpinned clips expire after <strong className="text-ink">{retention} {retention === 1 ? 'day' : 'days'}</strong>. Pinned clips are exempt.
            </p>
          </div>
        </article>

        {/* Password Manager Protection */}
        <article className="rounded-3xl p-6 bg-surface border border-line-subtle shadow-[var(--shadow-card)] flex flex-col justify-between gap-4">
          <div>
            <h3 className="text-base font-bold text-ink">Skips password managers automatically</h3>
            <p className="mt-1.5 text-sm text-ink-secondary leading-relaxed">
              Copy a password from Bitwarden, 1Password, or KeePass? CLipp detects Windows
              confidential clipboard flags and skips saving it altogether.
            </p>
          </div>

          <div className="rounded-2xl p-3.5 bg-surface-muted border border-line-subtle flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-ink truncate">Password manager copy</p>
              <p className="text-xs text-ink-muted font-mono">••••••••••••</p>
            </div>
            <span className="flex-shrink-0 px-2.5 py-1 rounded-full text-xs font-semibold bg-status-success-bg text-status-success-ink border border-status-success-border">
              Skipped
            </span>
          </div>
        </article>
      </div>
    </section>
  )
}
