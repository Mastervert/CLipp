import React, { useCallback, useEffect, useRef, useState } from 'react'
import type { AppSettings, Clip, SettingsUpdatePayload, VaultStatus } from '../../shared/types'
import { useSyncTheme } from '../utils/theme'
import { ClipList } from './components/ClipList'
import { FilterBar } from './components/FilterBar'
import { FolderBar } from './components/FolderBar'
import { SearchBar } from './components/SearchBar'
import { SettingsDrawer } from './components/SettingsDrawer'
import { VaultGate } from './components/VaultGate'
import { useClips } from './hooks/useClips'
import { useFolders } from './hooks/useFolders'

const QUICK_SELECT_BUFFER_MS = 350

const INITIAL_VAULT_STATUS: VaultStatus = {
  isInitialized: false,
  isUnlocked: false,
  failedAttempts: 0,
  retryAfterMs: 0
}

const INITIAL_SETTINGS: AppSettings = {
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
  widgetPosition: {
    edge: 'right',
    yRatio: 0.5,
    displayId: null
  }
}

function extractDigitFromKeyEvent(e: KeyboardEvent): string | null {
  if (/^[0-9]$/.test(e.key)) {
    return e.key
  }
  if (/^Digit[0-9]$/.test(e.code)) {
    return e.code.slice(5)
  }
  if (/^Numpad[0-9]$/.test(e.code)) {
    return e.code.slice(6)
  }
  return null
}

export function PopoverApp(): React.JSX.Element {
  const [vaultStatus, setVaultStatus] = useState<VaultStatus>(INITIAL_VAULT_STATUS)
  const [vaultLoaded, setVaultLoaded] = useState<boolean>(false)
  const [settings, setSettings] = useState<AppSettings>(INITIAL_SETTINGS)
  const [settingsOpen, setSettingsOpen] = useState<boolean>(false)
  const [selectedFolderId, setSelectedFolderId] = useState<number | null>(null)
  const [expandedClip, setExpandedClip] = useState<Clip | null>(null)
  const [focusSignal, setFocusSignal] = useState<number>(0)
  const [selectedIndex, setSelectedIndex] = useState<number>(0)
  const [copiedClipId, setCopiedClipId] = useState<number | null>(null)

  const searchInputRef = useRef<HTMLInputElement>(null)
  const listContainerRef = useRef<HTMLDivElement>(null)
  const copiedTimerRef = useRef<number | null>(null)
  const digitBufferRef = useRef<string>('')
  const digitTimerRef = useRef<number | null>(null)

  const resolvedTheme = useSyncTheme(settings.theme)

  const { folders, refreshFolders } = useFolders(vaultStatus.isUnlocked)
  const {
    clips,
    loading,
    search,
    filter,
    sortBy,
    setSearch,
    setFilter,
    setSortBy,
    refresh
  } = useClips(vaultStatus.isUnlocked, selectedFolderId)

  // Hydrate initial vault status and settings + subscribe to push events
  useEffect(() => {
    let mounted = true

    const hydrate = async (): Promise<void> => {
      try {
        const [status, currentSettings] = await Promise.all([
          window.clipp.getVaultStatus(),
          window.clipp.getSettings()
        ])
        if (!mounted) return
        setVaultStatus(status)
        setSettings(currentSettings)
      } catch (err) {
        console.error('[PopoverApp] Initial hydration failed:', err)
      } finally {
        if (mounted) {
          setVaultLoaded(true)
        }
      }
    }

    void hydrate()

    const unsubVault = window.clipp.onVaultStateChanged((nextStatus) => {
      setVaultStatus(nextStatus)
      if (!nextStatus.isUnlocked) {
        setSettingsOpen(false)
        setExpandedClip(null)
        setSelectedFolderId(null)
        setSearch('')
      }
    })

    const unsubSettings = window.clipp.onSettingsChanged((nextSettings) => {
      setSettings(nextSettings)
    })

    const unsubOpened = window.clipp.onPopoverOpened(() => {
      setFocusSignal((n) => n + 1)
      setSelectedIndex(0)
      setExpandedClip(null)
      if (listContainerRef.current) {
        listContainerRef.current.scrollTop = 0
      }
    })

    return () => {
      mounted = false
      unsubVault()
      unsubSettings()
      unsubOpened()
      if (copiedTimerRef.current !== null) {
        window.clearTimeout(copiedTimerRef.current)
      }
      if (digitTimerRef.current !== null) {
        window.clearTimeout(digitTimerRef.current)
      }
    }
  }, [setSearch])

  // If the currently selected folder was deleted, return to All Folders
  useEffect(() => {
    if (selectedFolderId !== null && !folders.some((f) => f.id === selectedFolderId)) {
      setSelectedFolderId(null)
    }
  }, [folders, selectedFolderId])

  // Auto-focus search input whenever popover opens or vault unlocks
  useEffect(() => {
    if (!vaultStatus.isUnlocked || settingsOpen || expandedClip !== null) {
      return
    }
    const timer = window.setTimeout(() => {
      searchInputRef.current?.focus()
      searchInputRef.current?.select()
    }, 15)
    return () => window.clearTimeout(timer)
  }, [vaultStatus.isUnlocked, settingsOpen, expandedClip, focusSignal])

  // Clamp selectedIndex when clip list length changes
  useEffect(() => {
    if (clips.length === 0) {
      setSelectedIndex(0)
    } else if (selectedIndex >= clips.length) {
      setSelectedIndex(clips.length - 1)
    }
  }, [clips.length, selectedIndex])

  const handleCopyClip = useCallback(async (id: number): Promise<void> => {
    setCopiedClipId(id)
    if (copiedTimerRef.current !== null) {
      window.clearTimeout(copiedTimerRef.current)
    }
    copiedTimerRef.current = window.setTimeout(() => {
      setCopiedClipId(null)
    }, 900)

    try {
      await window.clipp.copyClip(id)
    } catch (err) {
      console.error('[PopoverApp] copyClip failed:', err)
      setCopiedClipId(null)
    }
  }, [])

  const handleTogglePin = useCallback(
    async (id: number): Promise<void> => {
      try {
        await window.clipp.togglePinClip(id)
        await refresh()
      } catch (err) {
        console.error('[PopoverApp] togglePinClip failed:', err)
      }
    },
    [refresh]
  )

  const handleRenameClip = useCallback(
    async (id: number, title: string | null): Promise<void> => {
      try {
        await window.clipp.renameClip(id, title)
        await refresh()
      } catch (err) {
        console.error('[PopoverApp] renameClip failed:', err)
      }
    },
    [refresh]
  )

  const handleSetClipFolder = useCallback(
    async (id: number, folderId: number | null): Promise<void> => {
      try {
        await window.clipp.setClipFolder(id, folderId)
        await refresh()
      } catch (err) {
        console.error('[PopoverApp] setClipFolder failed:', err)
      }
    },
    [refresh]
  )

  const handleOpenLink = useCallback(async (id: number): Promise<void> => {
    try {
      await window.clipp.openExternalLink(id)
    } catch (err) {
      console.error('[PopoverApp] openExternalLink failed:', err)
    }
  }, [])

  const handleDeleteClip = useCallback(
    async (id: number): Promise<void> => {
      try {
        await window.clipp.deleteClip(id)
        await refresh()
      } catch (err) {
        console.error('[PopoverApp] deleteClip failed:', err)
      }
    },
    [refresh]
  )

  const handleCreateFolder = useCallback(
    async (name: string): Promise<void> => {
      try {
        const created = await window.clipp.createFolder(name)
        await refreshFolders()
        if (created) {
          setSelectedFolderId(created.id)
        }
      } catch (err) {
        console.error('[PopoverApp] createFolder failed:', err)
      }
    },
    [refreshFolders]
  )

  const handleRenameFolder = useCallback(
    async (id: number, name: string): Promise<void> => {
      try {
        await window.clipp.renameFolder(id, name)
        await refreshFolders()
      } catch (err) {
        console.error('[PopoverApp] renameFolder failed:', err)
      }
    },
    [refreshFolders]
  )

  const handleDeleteFolder = useCallback(
    async (id: number): Promise<void> => {
      try {
        await window.clipp.deleteFolder(id)
        if (selectedFolderId === id) {
          setSelectedFolderId(null)
        }
        await Promise.all([refreshFolders(), refresh()])
      } catch (err) {
        console.error('[PopoverApp] deleteFolder failed:', err)
      }
    },
    [refreshFolders, refresh, selectedFolderId]
  )

  const handleUpdateSetting = useCallback(async (payload: SettingsUpdatePayload): Promise<void> => {
    try {
      const updated = await window.clipp.updateSetting(payload)
      setSettings(updated)
    } catch (err) {
      console.error('[PopoverApp] updateSetting failed:', err)
    }
  }, [])

  const handleClearClips = useCallback(
    async (includePinned: boolean): Promise<number> => {
      try {
        const count = await window.clipp.clearAllClips(includePinned)
        await refresh()
        return count
      } catch (err) {
        console.error('[PopoverApp] clearAllClips failed:', err)
        return 0
      }
    },
    [refresh]
  )

  const handleLockVault = useCallback(async (): Promise<void> => {
    try {
      const nextStatus = await window.clipp.lockVault()
      setVaultStatus(nextStatus)
      setSettingsOpen(false)
      setExpandedClip(null)
      setSelectedFolderId(null)
      setSearch('')
    } catch (err) {
      console.error('[PopoverApp] lockVault failed:', err)
    }
  }, [setSearch])

  // Global keyboard navigation + customizable quick-number paste
  useEffect(() => {
    const clearDigitBuffer = (): void => {
      digitBufferRef.current = ''
      if (digitTimerRef.current !== null) {
        window.clearTimeout(digitTimerRef.current)
        digitTimerRef.current = null
      }
    }

    const triggerSlotCopy = (slotNumber: number): void => {
      const { quickSelectMin, quickSelectMax } = settings
      if (slotNumber < quickSelectMin || slotNumber > quickSelectMax) {
        return
      }
      const clip = clips[slotNumber - 1]
      if (clip) {
        setSelectedIndex(slotNumber - 1)
        void handleCopyClip(clip.id)
      }
    }

    const onKeyDown = (e: KeyboardEvent): void => {
      const activeEl = document.activeElement as HTMLElement | null
      const isInlineInput = activeEl?.dataset.clippInlineInput === 'true'
      if (isInlineInput) {
        return
      }

      if (e.key === 'Escape') {
        e.preventDefault()
        clearDigitBuffer()
        if (expandedClip !== null) {
          setExpandedClip(null)
        } else if (settingsOpen) {
          setSettingsOpen(false)
        } else {
          window.clipp.closePopover(true)
        }
        return
      }

      if (!vaultStatus.isUnlocked || settingsOpen || expandedClip !== null || clips.length === 0) {
        return
      }

      // Quick-Number Paste handling
      const digit = extractDigitFromKeyEvent(e)
      if (digit !== null && settings.quickSelectStyle !== 'off') {
        const style = settings.quickSelectStyle
        const matchesStyle =
          (style === 'direct' &&
            !e.altKey &&
            !e.ctrlKey &&
            !e.metaKey &&
            search.length === 0) ||
          (style === 'alt' && e.altKey && !e.ctrlKey && !e.metaKey) ||
          (style === 'ctrl' && e.ctrlKey && !e.altKey && !e.metaKey)

        if (matchesStyle) {
          e.preventDefault()
          const nextBuffer = digitBufferRef.current + digit
          const parsed = Number.parseInt(nextBuffer, 10)
          const maxPossibleSlot = Math.min(settings.quickSelectMax, clips.length)

          if (!Number.isFinite(parsed) || parsed === 0) {
            clearDigitBuffer()
            return
          }

          // Check whether a longer valid multi-digit slot starting with `nextBuffer` exists
          const canExtend = parsed * 10 <= maxPossibleSlot

          if (!canExtend) {
            clearDigitBuffer()
            triggerSlotCopy(parsed)
          } else {
            digitBufferRef.current = nextBuffer
            if (digitTimerRef.current !== null) {
              window.clearTimeout(digitTimerRef.current)
            }
            digitTimerRef.current = window.setTimeout(() => {
              const buffered = Number.parseInt(digitBufferRef.current, 10)
              clearDigitBuffer()
              if (Number.isFinite(buffered)) {
                triggerSlotCopy(buffered)
              }
            }, QUICK_SELECT_BUFFER_MS)
          }
          return
        }
      }

      if (e.key === 'ArrowDown') {
        e.preventDefault()
        clearDigitBuffer()
        setSelectedIndex((prev) => Math.min(clips.length - 1, prev + 1))
      } else if (e.key === 'ArrowUp') {
        e.preventDefault()
        clearDigitBuffer()
        setSelectedIndex((prev) => Math.max(0, prev - 1))
      } else if (e.key === 'Enter') {
        const activeTag = (activeEl?.tagName ?? '').toLowerCase()
        if (activeTag === 'button') {
          return
        }
        const target = clips[selectedIndex]
        if (target) {
          e.preventDefault()
          clearDigitBuffer()
          void handleCopyClip(target.id)
        }
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      clearDigitBuffer()
    }
  }, [vaultStatus.isUnlocked, settingsOpen, expandedClip, clips, selectedIndex, settings, search, handleCopyClip])

  const quickHint =
    settings.quickSelectStyle === 'off'
      ? ''
      : settings.quickSelectStyle === 'direct'
        ? ` · ${settings.quickSelectMin}-${settings.quickSelectMax} Quick`
        : settings.quickSelectStyle === 'alt'
          ? ` · Alt+# Quick`
          : ` · Ctrl+# Quick`

  return (
    <div className="w-screen h-screen p-2 bg-transparent select-none">
      <div className="relative w-full h-full flex flex-col rounded-2xl overflow-hidden bg-[#F7FAFF] dark:bg-slate-900 border border-[#CFE0FA] dark:border-slate-700/90 shadow-[0_8px_24px_rgba(15,23,42,0.18)]">
        {!vaultLoaded ? (
          <div className="flex-1 flex items-center justify-center text-xs text-slate-400">
            Loading CLipp...
          </div>
        ) : !vaultStatus.isUnlocked ? (
          <VaultGate
            status={vaultStatus}
            focusSignal={focusSignal}
            onVaultStatusChange={(nextStatus) => {
              setVaultStatus(nextStatus)
              if (nextStatus.isUnlocked) {
                setFocusSignal((n) => n + 1)
              }
            }}
          />
        ) : (
          <>
            <SearchBar
              inputRef={searchInputRef}
              search={search}
              isPaused={settings.pauseCapture}
              settingsOpen={settingsOpen}
              resolvedTheme={resolvedTheme}
              onSearchChange={(val) => {
                setSearch(val)
                setSelectedIndex(0)
                if (settingsOpen) setSettingsOpen(false)
              }}
              onToggleTheme={() =>
                void handleUpdateSetting({
                  key: 'theme',
                  value: resolvedTheme === 'dark' ? 'light' : 'dark'
                })
              }
              onTogglePause={() =>
                void handleUpdateSetting({
                  key: 'pause_capture',
                  value: !settings.pauseCapture
                })
              }
              onLockVault={() => void handleLockVault()}
              onToggleSettings={() => setSettingsOpen((prev) => !prev)}
            />

            {settings.pauseCapture && !settingsOpen && (
              <div className="mx-3 mb-2 px-2.5 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-amber-200/90 dark:border-amber-800/80 flex items-center justify-between text-[11px] text-amber-800 dark:text-amber-200">
                <span>Clipboard capture is paused</span>
                <button
                  type="button"
                  onClick={() =>
                    void handleUpdateSetting({ key: 'pause_capture', value: false })
                  }
                  className="font-semibold underline hover:no-underline"
                >
                  Resume
                </button>
              </div>
            )}

            {settingsOpen ? (
              <SettingsDrawer
                settings={settings}
                onClose={() => setSettingsOpen(false)}
                onUpdateSetting={handleUpdateSetting}
                onClearClips={handleClearClips}
              />
            ) : (
              <>
                <FilterBar
                  filter={filter}
                  sortBy={sortBy}
                  onFilterChange={(nextFilter) => {
                    setFilter(nextFilter)
                    setSelectedIndex(0)
                  }}
                  onSortChange={(nextSort) => {
                    setSortBy(nextSort)
                    setSelectedIndex(0)
                  }}
                />

                <FolderBar
                  folders={folders}
                  selectedFolderId={selectedFolderId}
                  onSelectFolder={(folderId) => {
                    setSelectedFolderId(folderId)
                    setSelectedIndex(0)
                  }}
                  onCreateFolder={handleCreateFolder}
                  onRenameFolder={handleRenameFolder}
                  onDeleteFolder={handleDeleteFolder}
                />

                <ClipList
                  listRef={listContainerRef}
                  clips={clips}
                  folders={folders}
                  loading={loading}
                  search={search}
                  filter={filter}
                  selectedFolderId={selectedFolderId}
                  selectedIndex={selectedIndex}
                  copiedClipId={copiedClipId}
                  quickSelectStyle={settings.quickSelectStyle}
                  quickSelectMin={settings.quickSelectMin}
                  quickSelectMax={settings.quickSelectMax}
                  onSelectIndex={setSelectedIndex}
                  onCopy={(id) => void handleCopyClip(id)}
                  onTogglePin={(id) => void handleTogglePin(id)}
                  onRename={handleRenameClip}
                  onSetFolder={handleSetClipFolder}
                  onExpand={(clip) => setExpandedClip(clip)}
                  onOpenLink={(id) => void handleOpenLink(id)}
                  onDelete={(id) => void handleDeleteClip(id)}
                  onClearFilters={() => {
                    setSearch('')
                    setFilter('all')
                    setSelectedFolderId(null)
                    searchInputRef.current?.focus()
                  }}
                />

                {/* Compact Keyboard Hint Footer */}
                <div className="px-3 py-1.5 border-t border-[#E3ECFC] dark:border-slate-800 bg-[#F2F7FF]/90 dark:bg-slate-950/60 flex items-center justify-between text-[10px] text-slate-400 dark:text-slate-500">
                  <span className="truncate">
                    ↑↓ Move · Enter Copy{quickHint}
                  </span>
                  <span className="font-medium text-[#4C82F7] dark:text-blue-400 flex-shrink-0">
                    AES-256
                  </span>
                </div>
              </>
            )}

            {/* In-Popover Full-Clip Viewer Modal (strictly plain text) */}
            {expandedClip !== null && (
              <div
                role="dialog"
                aria-modal="true"
                aria-label="Full clip preview"
                className="absolute inset-0 z-20 flex flex-col bg-[#F7FAFF]/98 dark:bg-slate-900/98 backdrop-blur-sm p-3.5"
              >
                <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#E3ECFC] dark:border-slate-800">
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100 truncate">
                      {expandedClip.title ?? (expandedClip.type === 'link' ? 'Full Link' : 'Full Clip')}
                    </h3>
                    <p className="text-[11px] text-slate-400 dark:text-slate-500">
                      {expandedClip.content.length.toLocaleString()} characters
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setExpandedClip(null)}
                    aria-label="Close full clip view"
                    className="p-1.5 rounded-xl text-slate-500 dark:text-slate-400 hover:bg-[#E8F0FE] dark:hover:bg-slate-800 hover:text-slate-800 dark:hover:text-slate-100 transition-colors"
                  >
                    <svg viewBox="0 0 16 16" fill="none" className="w-4 h-4">
                      <path
                        d="M4 4l8 8M12 4l-8 8"
                        stroke="currentColor"
                        strokeWidth="1.6"
                        strokeLinecap="round"
                      />
                    </svg>
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto clipp-scroll my-2.5 rounded-xl bg-white dark:bg-slate-800/90 border border-[#E2ECFC] dark:border-slate-700 p-3 select-text">
                  <pre className="m-0 font-sans text-[12.5px] leading-relaxed text-slate-800 dark:text-slate-200 whitespace-pre-wrap break-words">
                    {expandedClip.content}
                  </pre>
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setExpandedClip(null)}
                    className="flex-1 py-2 px-3 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-[#D4E2FA] dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors"
                  >
                    Close (Esc)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const clipId = expandedClip.id
                      setExpandedClip(null)
                      void handleCopyClip(clipId)
                    }}
                    className="flex-1 py-2 px-3 rounded-xl text-xs font-semibold text-white bg-[#4C82F7] hover:bg-[#3A70E8] shadow-sm transition-colors"
                  >
                    Copy Clip
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}
