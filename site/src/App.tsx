import React, { useCallback, useEffect, useRef, useState } from 'react'
import { CpBubbleLogo } from './components/CpBubbleLogo'
import { FeatureShowcase } from './components/FeatureShowcase'
import { HeroPreview } from './components/HeroPreview'
import { HowItWorks } from './components/HowItWorks'

const DOWNLOAD_URL =
  'https://github.com/Mastervert/CLipp/releases/download/v1.1.0/CLipp-1.1.0-Setup-x64.exe'
const SHA256_SUMS_URL =
  'https://github.com/Mastervert/CLipp/releases/download/v1.1.0/SHA256SUMS.txt'
const REPO_URL = 'https://github.com/Mastervert/CLipp'
const RELEASES_URL = 'https://github.com/Mastervert/CLipp/releases'
const SECURITY_MD_URL = 'https://github.com/Mastervert/CLipp/blob/main/SECURITY.md'
const ADVISORIES_URL = 'https://github.com/Mastervert/CLipp/security/advisories'
const LICENSE_URL = 'https://github.com/Mastervert/CLipp/blob/main/LICENSE'
const SITE_URL = 'https://mastervert.github.io/CLipp/'
const SHA256_CHECKSUM = '28ecb617bb196b3d3808787648120ea52b1b7f9d73c981f71da7d416c6f5f68c'
const POWERSHELL_CMD = 'Get-FileHash .\\CLipp-1.1.0-Setup-x64.exe -Algorithm SHA256'

const FAQ_ITEMS = [
  {
    q: 'Does CLipp work on Mac, Linux, or phones?',
    a: 'No — CLipp is built specifically for Windows 10 and Windows 11 (64-bit / x64). If you are viewing this page on a phone or Mac, use the copy-link button above to send the page to your Windows PC.'
  },
  {
    q: 'Why does Windows SmartScreen show a warning?',
    a: 'Code-signing certificates cost hundreds of dollars per year. Because CLipp is a free, open-source indie project, Windows marks the installer as unrecognized until enough people install it. You can verify the exact SHA-256 checksum above, then click More info → Run anyway.'
  },
  {
    q: 'Does CLipp save screenshots or images?',
    a: 'No. CLipp v1.1 focuses strictly on Text and Links so your local encrypted database stays fast, searchable, and lightweight.'
  },
  {
    q: 'What happens if I forget my Master Password?',
    a: 'Because CLipp encrypts your clips locally and has no cloud account or servers, there is no password recovery. If you forget it, you can use Reset Vault to clear old clips and start fresh with a new password.'
  }
] as const

const TECH_SPECS = [
  {
    label: 'Encryption & Key Derivation',
    value: 'AES-256-GCM (fresh 12-byte IV per item) · scrypt (N=16384, r=8, p=1) · Keyed HMAC-SHA256 deduplication'
  },
  {
    label: 'Network & Privacy',
    value: "100% local & offline · Production CSP connect-src 'none' · Zero telemetry, zero analytics, zero cloud sync"
  },
  {
    label: 'Secret & Lock Protection',
    value:
      'Skips Windows confidential clipboard markers (ExcludeClipboardContentFromMonitorProcessing, CanIncludeInClipboardHistory, Clipboard Viewer Ignore) · Auto-lock on sleep, lock, or idle (Never / 15m / 30m / 1h) with RAM key zeroing · Atomic Change Master Password'
  },
  {
    label: 'Platform, Scope & Footprint',
    value:
      'Windows 10 & 11 (x64) · Text & Links only · Installer 128.9 MB (~130 MB) · Installed ~150–250 MB (Electron runtime) · License GPL-3.0-only'
  }
] as const

function SunIcon(): React.JSX.Element {
  return (
    <svg viewBox="0 0 20 20" fill="none" aria-hidden="true" className="w-4 h-4">
      <circle cx="10" cy="10" r="3.3" stroke="currentColor" strokeWidth="1.6" />
      <path
        d="M10 2.6v1.6M10 15.8v1.6M2.6 10h1.6M15.8 10h1.6M4.8 4.8l1.1 1.1M14.1 14.1l1.1 1.1M15.2 4.8l-1.1 1.1M5.9 14.1l-1.1 1.1"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  )
}

function MoonIcon(): React.JSX.Element {
  return (
    <svg viewBox="0 0 20 20" fill="none" aria-hidden="true" className="w-4 h-4">
      <path
        d="M15.6 12.2A5.8 5.8 0 0 1 7.8 4.4a6 6 0 1 0 7.8 7.8Z"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function DownloadIcon(): React.JSX.Element {
  return (
    <svg viewBox="0 0 20 20" fill="none" aria-hidden="true" className="w-4 h-4 flex-shrink-0">
      <path
        d="M10 3v9.5m0 0-3.5-3.5M10 12.5l3.5-3.5M4 15.5h12"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function GitHubIcon(): React.JSX.Element {
  return (
    <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" className="w-4 h-4 flex-shrink-0">
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M10 1.8a8.2 8.2 0 0 0-2.59 15.98c.41.08.56-.18.56-.4v-1.4c-2.28.5-2.76-1.1-2.76-1.1-.37-.95-.91-1.2-.91-1.2-.74-.5.06-.49.06-.49.82.06 1.25.84 1.25.84.73 1.25 1.92.89 2.38.68.07-.53.29-.89.52-1.1-1.82-.2-3.73-.91-3.73-4.05 0-.9.32-1.63.84-2.2-.08-.21-.36-1.04.08-2.17 0 0 .69-.22 2.25.84a7.8 7.8 0 0 1 4.1 0c1.56-1.06 2.25-.84 2.25-.84.44 1.13.16 1.96.08 2.17.52.57.84 1.3.84 2.2 0 3.15-1.91 3.84-3.74 4.04.3.25.56.75.56 1.52v2.25c0 .22.15.48.57.4A8.2 8.2 0 0 0 10 1.8Z"
      />
    </svg>
  )
}

function RevealBlock({ children }: { children: React.ReactNode }): React.JSX.Element {
  const ref = useRef<HTMLDivElement | null>(null)
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    const el = ref.current
    if (!el || typeof IntersectionObserver === 'undefined') {
      setVisible(true)
      return
    }
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduced) {
      setVisible(true)
      return
    }
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setVisible(true)
            observer.disconnect()
            break
          }
        }
      },
      { threshold: 0.08 }
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  return (
    <div ref={ref} data-visible={visible ? 'true' : 'false'} className="reveal-block">
      {children}
    </div>
  )
}

export function App(): React.JSX.Element {
  const [dark, setDark] = useState<boolean>(() =>
    typeof document !== 'undefined' ? document.documentElement.classList.contains('dark') : false
  )
  const [isNonWindows, setIsNonWindows] = useState<boolean>(false)
  const [downloadStarted, setDownloadStarted] = useState<boolean>(false)
  const [copiedTarget, setCopiedTarget] = useState<'sha' | 'ps' | 'link' | null>(null)
  const [copyError, setCopyError] = useState<string | null>(null)
  const [liveStatus, setLiveStatus] = useState<string>('')

  const copyTimerRef = useRef<number | null>(null)

  useEffect(() => {
    document.documentElement.dataset.revealReady = 'true'
    const ua = navigator.userAgent || ''
    const isWin = /Windows/i.test(ua)
    setIsNonWindows(!isWin)

    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current)
      }
    }
  }, [])

  useEffect(() => {
    const root = document.documentElement
    if (dark) {
      root.classList.add('dark')
    } else {
      root.classList.remove('dark')
    }
    try {
      localStorage.setItem('clipp-site-theme', dark ? 'dark' : 'light')
    } catch {
      // Ignore restricted storage contexts
    }
  }, [dark])

  const announce = useCallback((message: string) => {
    setLiveStatus(message)
  }, [])

  const copyText = async (
    value: string,
    target: 'sha' | 'ps' | 'link',
    successMessage: string
  ): Promise<void> => {
    setCopyError(null)
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current)
    }

    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error('Clipboard API unavailable')
      }
      await navigator.clipboard.writeText(value)
      setCopiedTarget(target)
      announce(successMessage)
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedTarget((curr) => (curr === target ? null : curr))
        copyTimerRef.current = null
      }, 2000)
    } catch {
      setCopiedTarget(null)
      const fallbackMsg = 'Could not copy automatically — please select and copy the text manually.'
      setCopyError(fallbackMsg)
      announce(fallbackMsg)
    }
  }

  const handleDownloadClick = (): void => {
    setDownloadStarted(true)
    announce(
      'Starting CLipp v1.1.0 download. If Windows SmartScreen appears, choose More info then Run anyway.'
    )
  }

  return (
    <div className="min-h-screen flex flex-col bg-canvas text-ink transition-colors duration-200">
      {/* Screen-reader live region for copy & download feedback */}
      <div role="status" aria-live="polite" className="sr-only">
        {liveStatus}
      </div>

      {/* Skip to content link */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2.5 focus:rounded-xl focus:bg-accent focus:text-ink-on-accent focus:text-sm focus:font-semibold"
      >
        Skip to content
      </a>

      {/* Subtle Ambient Top Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 h-[420px] -z-10"
        style={{ background: 'var(--ambient-glow)' }}
      />

      {/* Sticky Navigation */}
      <header
        className="sticky top-0 z-30 backdrop-blur-md border-b border-line-subtle"
        style={{ backgroundColor: 'var(--surface-nav)' }}
      >
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <a
            href="#"
            className="group inline-flex items-center gap-2.5 min-h-[44px] pr-1 rounded-xl"
          >
            <CpBubbleLogo size={34} />
            <span className="text-lg font-bold tracking-tight text-ink">CLipp</span>
            <span className="hidden sm:inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-accent-soft text-accent-soft-ink">
              v1.1.0
            </span>
          </a>

          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-ink-secondary"
          >
            <a href="#how-it-works" className="py-2 hover:text-accent transition-colors">
              How it works
            </a>
            <a href="#features" className="py-2 hover:text-accent transition-colors">
              Features
            </a>
            <a href="#security" className="py-2 hover:text-accent transition-colors">
              Under the Hood
            </a>
            <a href="#verify" className="py-2 hover:text-accent transition-colors">
              Verify &amp; Install
            </a>
          </nav>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setDark((d) => !d)}
              aria-label={dark ? 'Switch page to light mode' : 'Switch page to dark mode'}
              title={dark ? 'Switch to light mode' : 'Switch to dark mode'}
              className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-xl bg-surface border border-line-subtle text-ink-secondary hover:border-accent hover:text-accent transition-colors"
            >
              {dark ? <SunIcon /> : <MoonIcon />}
            </button>
            <a
              href={DOWNLOAD_URL}
              onClick={handleDownloadClick}
              className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold text-ink-on-accent bg-accent hover:bg-accent-hover transition-[background-color,transform] active:scale-[0.98]"
              style={{ boxShadow: 'var(--shadow-cta)' }}
            >
              <span>Download (.exe)</span>
            </a>
          </div>
        </div>

        {/* Compact Mobile Navigation Strip */}
        <nav
          aria-label="Mobile section navigation"
          className="md:hidden border-t border-line-subtle overflow-x-auto"
        >
          <div className="max-w-6xl mx-auto px-4 flex items-center gap-1">
            {[
              { href: '#how-it-works', label: 'How it works' },
              { href: '#features', label: 'Features' },
              { href: '#security', label: 'Security' },
              { href: '#verify', label: 'Verify' }
            ].map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="flex-shrink-0 min-h-[44px] inline-flex items-center px-3 text-xs font-semibold text-ink-secondary hover:text-accent transition-colors"
              >
                {item.label}
              </a>
            ))}
          </div>
        </nav>
      </header>

      <main id="main-content" className="flex-1">
        {/* Hero Section */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-10 pb-16 lg:pt-16 lg:pb-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-8 items-center">
            {/* Left Column: Plain-English Value & CTAs */}
            <div className="lg:col-span-6 min-w-0 space-y-5">
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-accent-soft border border-line-accent text-xs font-semibold text-accent-soft-ink">
                <span aria-hidden="true" className="w-2 h-2 rounded-full bg-status-success-solid" />
                <span>Free &amp; open source for Windows 10 &amp; 11</span>
              </div>

              <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight leading-[1.12] text-ink">
                Never lose what you copied.
              </h1>

              <p className="text-base sm:text-lg text-ink-secondary leading-relaxed max-w-xl">
                Copy with <kbd className="px-1.5 py-0.5 rounded-md bg-surface border border-line-strong font-mono text-sm text-ink">Ctrl+C</kbd> like normal and find your text and links days later — locked privately on your Windows PC, never uploaded to the cloud.
              </p>

              {/* Single-row CTAs on 1440px desktop */}
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <a
                  href={DOWNLOAD_URL}
                  onClick={handleDownloadClick}
                  className="min-h-[48px] inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl text-sm sm:text-base font-semibold text-ink-on-accent bg-accent hover:bg-accent-hover transition-[background-color,transform] active:scale-[0.98] whitespace-nowrap"
                  style={{ boxShadow: 'var(--shadow-cta)' }}
                >
                  <DownloadIcon />
                  <span>Download for Windows (.exe)</span>
                </a>

                <a
                  href={REPO_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="min-h-[48px] inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl text-sm sm:text-base font-semibold bg-surface text-ink border border-line-strong hover:border-accent hover:text-accent transition-colors whitespace-nowrap"
                >
                  <GitHubIcon />
                  <span>View Source</span>
                </a>
              </div>

              {/* Clean Metadata Line */}
              <p className="text-xs sm:text-sm text-ink-muted">
                v1.1.0 for Windows 10 &amp; 11 (x64) — Free (GPL-3.0) — ~130 MB installer — Text &amp; Links only
              </p>

              {/* Post-Click Download Confirmation & SmartScreen Heads-up */}
              {downloadStarted && (
                <div className="rounded-2xl p-4 bg-status-warn-bg border border-status-warn-border text-sm text-status-warn-ink space-y-1.5">
                  <p className="font-semibold">
                    Downloading CLipp v1.1.0 (~130 MB)…
                  </p>
                  <p className="text-xs leading-relaxed">
                    Because CLipp is a free unsigned indie build, Windows SmartScreen may ask before
                    installing. Choose <strong>More info → Run anyway</strong> after checking the{' '}
                    <a href="#verify" className="underline font-semibold">
                      SHA-256 checksum below
                    </a>
                    .
                  </p>
                </div>
              )}

              {/* Friendly Non-Windows / Mobile Banner */}
              {isNonWindows && (
                <div className="rounded-2xl p-4 bg-surface border border-line-strong shadow-[var(--shadow-card)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-ink">
                      Viewing on a phone or non-Windows device?
                    </p>
                    <p className="text-xs text-ink-secondary mt-0.5">
                      CLipp runs on Windows 10 &amp; 11 (x64) only. Copy this link to open on your PC.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      void copyText(SITE_URL, 'link', 'Page link copied for your Windows PC.')
                    }
                    className="flex-shrink-0 min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold bg-accent-soft text-accent-soft-ink border border-line-accent hover:bg-accent hover:text-ink-on-accent transition-colors"
                  >
                    {copiedTarget === 'link' ? 'Link copied!' : 'Copy link for Windows PC'}
                  </button>
                </div>
              )}
            </div>

            {/* Right Column: Interactive CLipp Preview */}
            <div className="lg:col-span-6 min-w-0">
              <HeroPreview initialDark={dark} onAnnounce={announce} />
            </div>
          </div>
        </section>

        {/* 3-Step Everyday Walkthrough */}
        <RevealBlock>
          <HowItWorks />
        </RevealBlock>

        {/* Visual Feature Showcase with Micro-Demos */}
        <RevealBlock>
          <FeatureShowcase />
        </RevealBlock>

        {/* Under the Hood: Security & Technical Specs */}
        <RevealBlock>
          <section id="security" className="scroll-mt-32 md:scroll-mt-20 max-w-6xl mx-auto px-4 sm:px-6 py-16">
            <div className="rounded-3xl p-6 sm:p-8 bg-surface border border-line-subtle shadow-[var(--shadow-card)]">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
                <div className="max-w-2xl">
                  <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-ink">
                    Under the Hood
                  </h2>
                  <p className="mt-2 text-sm sm:text-base text-ink-secondary">
                    Everything you copy stays encrypted on your machine. Every claim below is
                    verifiable directly in the open-source repository.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <a
                    href={SECURITY_MD_URL}
                    target="_blank"
                    rel="noreferrer"
                    className="min-h-[44px] inline-flex items-center px-4 py-2 rounded-xl text-xs font-semibold bg-accent-soft text-accent-soft-ink border border-line-accent hover:bg-accent hover:text-ink-on-accent transition-colors"
                  >
                    Read SECURITY.md
                  </a>
                  <a
                    href={REPO_URL}
                    target="_blank"
                    rel="noreferrer"
                    className="min-h-[44px] inline-flex items-center px-4 py-2 rounded-xl text-xs font-semibold bg-surface-muted text-ink border border-line-subtle hover:border-accent transition-colors"
                  >
                    Inspect Source Code
                  </a>
                </div>
              </div>

              <dl className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {TECH_SPECS.map((spec) => (
                  <div
                    key={spec.label}
                    className="rounded-2xl p-5 bg-surface-muted border border-line-subtle"
                  >
                    <dt className="text-xs font-bold text-ink">{spec.label}</dt>
                    <dd className="mt-2 text-sm text-ink-secondary leading-relaxed break-words">
                      {spec.value}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          </section>
        </RevealBlock>

        {/* Verify & Install Section */}
        <RevealBlock>
          <section id="verify" className="scroll-mt-32 md:scroll-mt-20 max-w-6xl mx-auto px-4 sm:px-6 py-16">
            <div className="rounded-3xl p-6 sm:p-8 bg-surface border border-line-subtle shadow-[var(--shadow-card)]">
              <div className="max-w-2xl">
                <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-ink">
                  Verify &amp; Install in 3 Steps
                </h2>
                <p className="mt-2 text-sm sm:text-base text-ink-secondary">
                  Built transparently on GitHub Actions with a published SHA-256 checksum so you can
                  verify the installer before running it.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-8">
                <div className="rounded-2xl p-5 bg-surface-muted border border-line-subtle">
                  <span className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-accent text-ink-on-accent text-xs font-bold">
                    1
                  </span>
                  <h3 className="mt-3 text-base font-bold text-ink">Download Installer</h3>
                  <p className="mt-1.5 text-sm text-ink-secondary leading-relaxed">
                    Download{' '}
                    <code className="text-xs font-mono text-ink break-all">
                      CLipp-1.1.0-Setup-x64.exe
                    </code>{' '}
                    (~130 MB / 128.9 MB) for Windows 10 or 11 (x64) and compare its SHA-256 hash
                    below.
                  </p>
                </div>

                <div className="rounded-2xl p-5 bg-surface-muted border border-line-subtle">
                  <span className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-accent text-ink-on-accent text-xs font-bold">
                    2
                  </span>
                  <h3 className="mt-3 text-base font-bold text-ink">Windows SmartScreen</h3>
                  <p className="mt-1.5 text-sm text-ink-secondary leading-relaxed">
                    Because CLipp is a free unsigned indie build, Windows may show{' '}
                    <em>&ldquo;Windows protected your PC.&rdquo;</em> After verifying the checksum,
                    click <strong className="text-ink">More info → Run anyway</strong>.
                  </p>
                </div>

                <div className="rounded-2xl p-5 bg-surface-muted border border-line-subtle">
                  <span className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-accent text-ink-on-accent text-xs font-bold">
                    3
                  </span>
                  <h3 className="mt-3 text-base font-bold text-ink">Create Master Password</h3>
                  <p className="mt-1.5 text-sm text-ink-secondary leading-relaxed">
                    Set a memorable master password to initialize your local vault, then press{' '}
                    <kbd className="px-1.5 py-0.5 rounded bg-surface border border-line-strong text-xs font-mono text-ink">
                      Ctrl+Shift+V
                    </kbd>{' '}
                    anytime.
                  </p>
                  <div className="mt-3 rounded-xl p-3 bg-status-warn-bg border border-status-warn-border text-xs text-status-warn-ink leading-relaxed">
                    <strong>No Password Recovery:</strong> Your password never leaves your PC. If
                    forgotten, you will need to use <em>Reset Vault</em> (which clears saved clips)
                    to start fresh.
                  </div>
                </div>
              </div>

              {/* Copyable SHA-256 & PowerShell Verification Box */}
              <div className="mt-6 rounded-2xl p-4 sm:p-5 bg-canvas border border-line-strong space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-xs font-bold text-ink">
                        SHA-256 Checksum (CLipp-1.1.0-Setup-x64.exe)
                      </p>
                      <a
                        href={SHA256_SUMS_URL}
                        target="_blank"
                        rel="noreferrer"
                        className="text-xs font-semibold text-accent underline"
                      >
                        View SHA256SUMS.txt on GitHub
                      </a>
                    </div>
                    <code className="mt-1.5 block text-xs sm:text-sm font-mono text-ink break-all select-all">
                      {SHA256_CHECKSUM}
                    </code>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      void copyText(
                        SHA256_CHECKSUM,
                        'sha',
                        'SHA-256 checksum copied to clipboard.'
                      )
                    }
                    className={[
                      'flex-shrink-0 min-h-[44px] inline-flex items-center justify-center px-4 py-2.5 rounded-xl text-xs font-semibold transition-[background-color,transform] active:scale-95',
                      copiedTarget === 'sha'
                        ? 'bg-status-success-solid text-ink-on-accent'
                        : 'bg-accent hover:bg-accent-hover text-ink-on-accent'
                    ].join(' ')}
                  >
                    {copiedTarget === 'sha' ? 'Copied SHA-256!' : 'Copy SHA-256'}
                  </button>
                </div>

                <div className="pt-4 border-t border-line-subtle flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-ink-secondary">Verify in PowerShell</p>
                    <code className="mt-1 block text-xs font-mono text-ink break-all select-all">
                      {POWERSHELL_CMD}
                    </code>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      void copyText(
                        POWERSHELL_CMD,
                        'ps',
                        'PowerShell Get-FileHash command copied to clipboard.'
                      )
                    }
                    className={[
                      'flex-shrink-0 min-h-[44px] inline-flex items-center justify-center px-4 py-2.5 rounded-xl text-xs font-semibold border transition-[background-color,border-color,color,transform] active:scale-95',
                      copiedTarget === 'ps'
                        ? 'bg-status-success-solid text-ink-on-accent border-status-success-solid'
                        : 'bg-surface text-ink border-line-strong hover:border-accent hover:text-accent'
                    ].join(' ')}
                  >
                    {copiedTarget === 'ps' ? 'Copied command!' : 'Copy PowerShell command'}
                  </button>
                </div>

                {copyError && (
                  <p role="alert" className="text-xs font-medium text-status-warn-ink">
                    {copyError}
                  </p>
                )}
              </div>
            </div>
          </section>
        </RevealBlock>

        {/* Short Everyday FAQ */}
        <RevealBlock>
          <section className="max-w-4xl mx-auto px-4 sm:px-6 py-12">
            <h2 className="text-2xl font-bold tracking-tight text-ink mb-6">Common questions</h2>
            <div className="space-y-3">
              {FAQ_ITEMS.map((item) => (
                <details
                  key={item.q}
                  className="group rounded-2xl bg-surface border border-line-subtle shadow-[var(--shadow-card)] overflow-hidden"
                >
                  <summary className="list-none cursor-pointer min-h-[52px] px-5 py-4 flex items-center justify-between gap-4 text-sm font-semibold text-ink hover:text-accent transition-colors">
                    <span>{item.q}</span>
                    <span
                      aria-hidden="true"
                      className="flex-shrink-0 text-ink-muted transition-transform duration-200 group-open:rotate-45 text-lg leading-none"
                    >
                      +
                    </span>
                  </summary>
                  <p className="px-5 pb-5 text-sm text-ink-secondary leading-relaxed">{item.a}</p>
                </details>
              ))}
            </div>
          </section>
        </RevealBlock>

        {/* Closing Download + Releases Bar */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-6 pb-16">
          <div className="rounded-3xl p-6 sm:p-8 bg-surface border border-line-strong shadow-[var(--shadow-elevated)] flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="flex items-start sm:items-center gap-4">
              <CpBubbleLogo size={48} />
              <div>
                <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-ink">
                  Ready for a calmer, private Windows clipboard?
                </h2>
                <p className="mt-1 text-sm text-ink-secondary">
                  Free, open-source (GPL-3.0), ~130 MB installer for Windows 10 &amp; 11 (x64).
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 flex-shrink-0">
              <a
                href={DOWNLOAD_URL}
                onClick={handleDownloadClick}
                className="min-h-[48px] inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl text-sm font-semibold text-ink-on-accent bg-accent hover:bg-accent-hover transition-[background-color,transform] active:scale-[0.98]"
                style={{ boxShadow: 'var(--shadow-cta)' }}
              >
                <DownloadIcon />
                <span>Download v1.1.0 (.exe)</span>
              </a>
              <a
                href={RELEASES_URL}
                target="_blank"
                rel="noreferrer"
                className="min-h-[48px] inline-flex items-center justify-center px-5 py-3 rounded-2xl text-sm font-semibold bg-surface-muted text-ink border border-line-subtle hover:border-accent hover:text-accent transition-colors"
              >
                All Releases
              </a>
            </div>
          </div>
        </section>
      </main>

      {/* Minimal Footer (>= 44px mobile tap targets) */}
      <footer className="border-t border-line-subtle bg-surface">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-ink-muted">
          <div className="flex items-center gap-2.5">
            <CpBubbleLogo size={24} />
            <span>Copyright &copy; 2026 Raphael — Zero trackers, zero analytics.</span>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-1 sm:gap-2 font-medium">
            {[
              { href: REPO_URL, label: 'GitHub Repo' },
              { href: RELEASES_URL, label: 'Releases' },
              { href: ADVISORIES_URL, label: 'Report a Vulnerability' },
              { href: LICENSE_URL, label: 'GPL-3.0 License' }
            ].map((link) => (
              <a
                key={link.href}
                href={link.href}
                target="_blank"
                rel="noreferrer"
                className="min-h-[44px] inline-flex items-center px-3 rounded-xl text-ink-secondary hover:text-accent transition-colors"
              >
                {link.label}
              </a>
            ))}
          </div>
        </div>
      </footer>
    </div>
  )
}
