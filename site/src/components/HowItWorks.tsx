import React, { useEffect, useState } from 'react'
import { CpBubbleLogo } from './CpBubbleLogo'

const STEPS = [
  {
    number: '1',
    title: 'Copy like you always do',
    description:
      'Press Ctrl+C or right-click Copy in any app. CLipp quietly saves text and links in the background without getting in your way.',
    hint: 'Ctrl+C'
  },
  {
    number: '2',
    title: 'Open from any screen',
    description:
      'Click the floating CP bubble parked on your screen edge, or press Ctrl+Shift+V whenever you need something you copied earlier.',
    hint: 'Ctrl+Shift+V'
  },
  {
    number: '3',
    title: 'Paste in a single click',
    description:
      'Search, click a clip, or press its number (1–99). CLipp pastes it straight back into your previous window automatically.',
    hint: '1–99 or Click'
  }
] as const

export function HowItWorks(): React.JSX.Element {
  const [activeStep, setActiveStep] = useState(0)
  const [paused, setPaused] = useState(false)

  useEffect(() => {
    if (paused) return
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduced) return

    const id = window.setInterval(() => {
      setActiveStep((curr) => (curr + 1) % STEPS.length)
    }, 3800)

    return () => window.clearInterval(id)
  }, [paused])

  return (
    <section
      id="how-it-works"
      className="scroll-mt-32 md:scroll-mt-20 max-w-6xl mx-auto px-4 sm:px-6 py-16"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
        <div className="max-w-2xl">
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-ink">
            How you use CLipp every day
          </h2>
          <p className="mt-2 text-sm sm:text-base text-ink-secondary">
            Nothing new to learn. Keep copying normally, and reach back days later in seconds.
          </p>
        </div>

        {/* Synchronized Mini Visual State + Explicit Pause/Play Control */}
        <div className="inline-flex items-center gap-3 px-4 py-2 rounded-2xl bg-surface border border-line-subtle shadow-[var(--shadow-card)] self-start sm:self-auto">
          <CpBubbleLogo size={32} bounceTrigger={activeStep + 1} />
          <div className="text-xs">
            <p className="font-semibold text-ink tabular-nums">
              Step {activeStep + 1} of 3: {STEPS[activeStep].title}
            </p>
            <p className="text-ink-muted font-mono">{STEPS[activeStep].hint}</p>
          </div>
          <button
            type="button"
            onClick={() => setPaused((p) => !p)}
            aria-pressed={paused}
            aria-label={paused ? 'Resume step cycle' : 'Pause step cycle'}
            className="min-w-[44px] min-h-[44px] sm:min-w-[34px] sm:min-h-[34px] inline-flex items-center justify-center rounded-xl bg-surface-muted border border-line-subtle text-xs font-semibold text-ink-secondary hover:border-accent hover:text-accent transition-colors"
          >
            {paused ? 'Play' : 'Pause'}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {STEPS.map((step, index) => {
          const isActive = activeStep === index
          return (
            <button
              key={step.number}
              type="button"
              onClick={() => {
                setActiveStep(index)
                setPaused(true)
              }}
              aria-pressed={isActive}
              className={[
                'text-left rounded-3xl p-6 border transition-[background-color,border-color,box-shadow,transform] duration-200 active:scale-[0.99]',
                isActive
                  ? 'bg-surface border-accent shadow-[var(--shadow-elevated)]'
                  : 'bg-surface border-line-subtle shadow-[var(--shadow-card)] hover:border-line-strong'
              ].join(' ')}
            >
              <div className="flex items-center justify-between gap-3">
                <span
                  className={[
                    'inline-flex items-center justify-center w-8 h-8 rounded-full text-xs font-bold transition-colors',
                    isActive
                      ? 'bg-accent text-ink-on-accent'
                      : 'bg-accent-soft text-accent-soft-ink'
                  ].join(' ')}
                >
                  {step.number}
                </span>
                <kbd className="px-2.5 py-1 rounded-lg bg-surface-muted border border-line-subtle font-mono text-xs font-semibold text-ink-secondary">
                  {step.hint}
                </kbd>
              </div>
              <h3 className="mt-4 text-base font-bold text-ink">{step.title}</h3>
              <p className="mt-2 text-sm text-ink-secondary leading-relaxed">{step.description}</p>
            </button>
          )
        })}
      </div>
    </section>
  )
}
