import React, { useEffect, useMemo, useRef, useState } from 'react'
import { CpBubbleLogo } from './CpBubbleLogo'

interface DemoClip {
  id: number
  title: string
  content: string
  type: 'text' | 'link'
  folder: 'Work' | 'Links' | 'Notes'
  pinned: boolean
  timeAgo: string
}

const DEMO_CLIPS: readonly DemoClip[] = [
  {
    id: 1,
    title: 'Weekly Team Call',
    content: 'https://meet.example.com/product-sync-tuesday',
    type: 'link',
    folder: 'Links',
    pinned: true,
    timeAgo: 'Just now'
  },
  {
    id: 2,
    title: 'Office Shipping Address',
    content: '420 Cedar Ave, Suite 3B, Austin, TX 78701 — Attn: Front Desk',
    type: 'text',
    folder: 'Notes',
    pinned: true,
    timeAgo: '8m ago'
  },
  {
    id: 3,
    title: 'Quick Client Reply',
    content: 'Thanks for sending that over! I will review the draft and reply before 4 PM.',
    type: 'text',
    folder: 'Work',
    pinned: false,
    timeAgo: '26m ago'
  },
  {
    id: 4,
    title: 'PowerShell Verify Command',
    content: 'Get-FileHash .\\CLipp-1.1.0-Setup-x64.exe -Algorithm SHA256',
    type: 'text',
    folder: 'Work',
    pinned: false,
    timeAgo: '1h ago'
  }
]

const DEMO_FOLDERS = ['All', 'Work', 'Links', 'Notes'] as const

interface HeroPreviewProps {
  initialDark: boolean
  onAnnounce: (message: string) => void
}

export function HeroPreview({ initialDark, onAnnounce }: HeroPreviewProps): React.JSX.Element {
  const [previewDark, setPreviewDark] = useState<boolean>(initialDark)
  const [previewLocked, setPreviewLocked] = useState<boolean>(false)
  const [search, setSearch] = useState('')
  const [folder, setFolder] = useState<(typeof DEMO_FOLDERS)[number]>('All')
  const [copiedId, setCopiedId] = useState<number | null>(null)
  const [bounceCount, setBounceCount] = useState(0)

  const copyTimerRef = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current)
      }
    }
  }, [])

  const filteredClips = useMemo(() => {
    const q = search.trim().toLowerCase()
    return DEMO_CLIPS.filter((clip) => {
      if (folder !== 'All' && clip.folder !== folder) return false
      if (!q) return true
      return (
        clip.title.toLowerCase().includes(q) || clip.content.toLowerCase().includes(q)
      )
    })
  }, [search, folder])

  // Purely simulated copy inside the demo (never overwrites the visitor's real clipboard)
  const triggerDemoCopy = (clip: DemoClip): void => {
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current)
    }
    setCopiedId(clip.id)
    setBounceCount((n) => n + 1)
    onAnnounce(`Simulated copy for "${clip.title}" in the CLipp preview.`)
    copyTimerRef.current = window.setTimeout(() => {
      setCopiedId(null)
      copyTimerRef.current = null
    }, 1200)
  }

  // Scoped 1–4 and Alt+1..4 shortcuts inside the preview container only
  const handlePreviewKeyDown = (e: React.KeyboardEvent<HTMLDivElement>): void => {
    if (previewLocked) return
    const target = e.target as HTMLElement | null
    const isTypingInSearch = target?.tagName === 'INPUT' && !e.altKey
    if (isTypingInSearch) return
    if (e.ctrlKey || e.metaKey) return

    if (e.key >= '1' && e.key <= '4') {
      const idx = Number(e.key) - 1
      const match = filteredClips[idx]
      if (match) {
        e.preventDefault()
        triggerDemoCopy(match)
      }
    }
  }

  return (
    <div className="min-w-0 w-full flex flex-col items-center lg:items-end gap-3">
      <div className="w-full flex flex-col sm:flex-row items-center justify-center lg:justify-end gap-3.5 min-w-0">
        {/* Interactive CLipp Popover Mockup */}
        <div
          tabIndex={0}
          onKeyDown={handlePreviewKeyDown}
          aria-label="Interactive CLipp popover preview. Press 1 through 4 or click a clip to test."
          className={[
            previewDark ? 'preview-dark' : 'preview-light',
            'w-full max-w-[396px] min-w-0 rounded-3xl overflow-hidden border transition-colors duration-200'
          ].join(' ')}
          style={{
            backgroundColor: 'var(--pv-bg)',
            borderColor: 'var(--pv-border)',
            boxShadow: 'var(--shadow-elevated)'
          }}
        >
          {/* Preview Header & Search */}
          <div className="flex items-center gap-2 px-3.5 pt-3.5 pb-2.5">
            <div className="relative flex-1 min-w-0">
              <span
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-accent"
              >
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
                type="text"
                name="preview-search"
                autoComplete="off"
                spellCheck={false}
                value={search}
                disabled={previewLocked}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search saved clips…"
                aria-label="Search demo clips"
                className="w-full min-h-[44px] rounded-xl border pl-9 pr-3 py-2 text-xs transition-colors disabled:opacity-50"
                style={{
                  backgroundColor: 'var(--pv-input)',
                  borderColor: 'var(--pv-border)',
                  color: 'var(--pv-text)'
                }}
              />
            </div>

            <button
              type="button"
              onClick={() => {
                setPreviewLocked((locked) => !locked)
                onAnnounce(previewLocked ? 'Demo vault unlocked.' : 'Demo vault locked.')
              }}
              aria-pressed={previewLocked}
              aria-label={previewLocked ? 'Unlock demo vault' : 'Lock demo vault'}
              title={previewLocked ? 'Unlock demo vault' : 'Test Lock Vault'}
              className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-xl border transition-transform active:scale-95"
              style={{
                backgroundColor: previewLocked ? 'var(--accent-primary)' : 'var(--pv-card)',
                borderColor: previewLocked ? 'var(--accent-primary)' : 'var(--pv-border)',
                color: previewLocked ? 'var(--text-on-accent)' : 'var(--pv-subtext)'
              }}
            >
              <svg viewBox="0 0 20 20" fill="none" aria-hidden="true" className="w-4 h-4">
                <rect
                  x="4.5"
                  y="9"
                  width="11"
                  height="8"
                  rx="2"
                  stroke="currentColor"
                  strokeWidth="1.6"
                />
                {previewLocked ? (
                  <path
                    d="M7 9V6.8a3 3 0 0 1 6 0V9"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                  />
                ) : (
                  <path
                    d="M7 9V6.8a3 3 0 0 1 5.6-1.5"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                  />
                )}
              </svg>
            </button>

            <button
              type="button"
              onClick={() => setPreviewDark((d) => !d)}
              aria-pressed={previewDark}
              aria-label={
                previewDark ? 'Switch preview to light mode' : 'Switch preview to dark mode'
              }
              title="Toggle preview theme only"
              className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-xl border transition-transform active:scale-95"
              style={{
                backgroundColor: 'var(--pv-card)',
                borderColor: 'var(--pv-border)',
                color: 'var(--pv-subtext)'
              }}
            >
              {previewDark ? (
                <svg viewBox="0 0 20 20" fill="none" aria-hidden="true" className="w-4 h-4">
                  <circle cx="10" cy="10" r="3.2" stroke="currentColor" strokeWidth="1.6" />
                  <path
                    d="M10 2.6v1.6M10 15.8v1.6M2.6 10h1.6M15.8 10h1.6M4.8 4.8l1.1 1.1M14.1 14.1l1.1 1.1M15.2 4.8l-1.1 1.1M5.9 14.1l-1.1 1.1"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                  />
                </svg>
              ) : (
                <svg viewBox="0 0 20 20" fill="none" aria-hidden="true" className="w-4 h-4">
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
          </div>

          {/* Folder Filter Pills */}
          <div
            className="flex items-center gap-1.5 px-3.5 pb-2.5 border-b overflow-x-auto"
            style={{ borderColor: 'var(--pv-border)' }}
          >
            {DEMO_FOLDERS.map((item) => {
              const active = folder === item
              return (
                <button
                  key={item}
                  type="button"
                  disabled={previewLocked}
                  aria-pressed={active}
                  onClick={() => setFolder(item)}
                  className="flex-shrink-0 min-h-[44px] sm:min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors disabled:opacity-50"
                  style={{
                    backgroundColor: active ? 'var(--accent-primary)' : 'var(--pv-card)',
                    color: active ? 'var(--text-on-accent)' : 'var(--pv-subtext)',
                    border: active ? '1px solid var(--accent-primary)' : '1px solid var(--pv-border)'
                  }}
                >
                  {item}
                </button>
              )
            })}
          </div>

          {/* Body: Locked State vs Clip List */}
          <div className="p-3 min-h-[296px] flex flex-col">
            {previewLocked ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center px-4 py-8 gap-3">
                <CpBubbleLogo size={46} bounceTrigger={bounceCount} />
                <div>
                  <p className="text-sm font-bold" style={{ color: 'var(--pv-text)' }}>
                    Vault Locked
                  </p>
                  <p className="mt-1 text-xs leading-relaxed" style={{ color: 'var(--pv-subtext)' }}>
                    Keys are cleared from memory whenever you lock CLipp or your PC sleeps.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setPreviewLocked(false)
                    onAnnounce('Demo vault unlocked.')
                  }}
                  className="min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold bg-accent hover:bg-accent-hover text-ink-on-accent transition-transform active:scale-95"
                >
                  Unlock demo preview
                </button>
              </div>
            ) : filteredClips.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center py-10 gap-2.5">
                <p className="text-xs font-semibold" style={{ color: 'var(--pv-text)' }}>
                  No clips match &ldquo;{search}&rdquo;
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSearch('')
                    setFolder('All')
                  }}
                  className="min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold"
                  style={{
                    backgroundColor: 'var(--pv-badge-bg)',
                    color: 'var(--pv-badge-text)'
                  }}
                >
                  Reset preview
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                {filteredClips.map((clip, idx) => {
                  const isCopied = copiedId === clip.id
                  return (
                    <button
                      key={clip.id}
                      type="button"
                      onClick={() => triggerDemoCopy(clip)}
                      className="w-full text-left rounded-2xl p-3 border transition-[background-color,border-color,transform] duration-150 active:scale-[0.985]"
                      style={{
                        backgroundColor: isCopied ? 'var(--pv-copied-bg)' : 'var(--pv-card)',
                        borderColor: isCopied ? 'var(--pv-copied-border)' : 'var(--pv-border)'
                      }}
                    >
                      <div className="flex items-start gap-2.5">
                        <span
                          aria-hidden="true"
                          className="mt-0.5 flex-shrink-0 w-5 h-5 rounded-md border font-mono text-[11px] font-bold flex items-center justify-center"
                          style={{
                            backgroundColor: 'var(--pv-badge-bg)',
                            borderColor: 'var(--pv-badge-border)',
                            color: 'var(--pv-badge-text)'
                          }}
                        >
                          {idx + 1}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p
                            className="text-xs font-semibold truncate"
                            style={{ color: 'var(--pv-text)' }}
                          >
                            {clip.title}
                          </p>
                          <p
                            className="text-xs truncate mt-0.5"
                            style={{
                              color: clip.type === 'link' ? 'var(--pv-link)' : 'var(--pv-subtext)'
                            }}
                          >
                            {clip.content}
                          </p>
                        </div>
                      </div>

                      <div
                        className="mt-2 flex items-center justify-between gap-2 text-[11px]"
                        style={{ color: 'var(--pv-meta)' }}
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span>{clip.timeAgo}</span>
                          <span
                            className="px-2 py-0.5 rounded-full font-medium"
                            style={{
                              backgroundColor: 'var(--pv-footer)',
                              color: 'var(--pv-subtext)'
                            }}
                          >
                            {clip.folder}
                          </span>
                          {clip.pinned && (
                            <span
                              className="px-2 py-0.5 rounded-full font-medium"
                              style={{
                                backgroundColor: 'var(--pv-pin-bg)',
                                color: 'var(--pv-pin-text)'
                              }}
                            >
                              Pinned
                            </span>
                          )}
                        </div>
                        {isCopied ? (
                          <span className="px-2 py-0.5 rounded-full bg-status-success-solid text-ink-on-accent font-semibold">
                            Simulated copy!
                          </span>
                        ) : (
                          <span className="font-medium">Click or press {idx + 1}</span>
                        )}
                      </div>
                    </button>
                  )
                })}
              </div>
            )}
          </div>

          {/* Preview Footer */}
          <div
            className="px-3.5 py-2.5 border-t flex items-center justify-between gap-2 text-[11px]"
            style={{
              backgroundColor: 'var(--pv-footer)',
              borderColor: 'var(--pv-border)',
              color: 'var(--pv-meta)'
            }}
          >
            <span>Interactive demo (safe — won&apos;t overwrite your clipboard)</span>
            <span className="font-mono font-semibold flex-shrink-0" style={{ color: 'var(--pv-link)' }}>
              1–4
            </span>
          </div>
        </div>

        {/* Labeled Docked Floating CP Bubble (visible on both mobile & desktop) */}
        <div className="flex sm:flex-col items-center gap-2 flex-shrink-0">
          <button
            type="button"
            onClick={() => {
              setBounceCount((n) => n + 1)
              onAnnounce('CLipp floating bubble bounced.')
            }}
            aria-label="Animate floating CP bubble"
            className="min-w-[56px] min-h-[56px] inline-flex items-center justify-center rounded-2xl hover:scale-105 active:scale-95 transition-transform"
          >
            <CpBubbleLogo size={54} bounceTrigger={bounceCount} />
          </button>
          <span className="text-xs font-medium text-ink-muted text-center max-w-[96px] leading-snug">
            Tap the CP bubble
          </span>
        </div>
      </div>
    </div>
  )
}
