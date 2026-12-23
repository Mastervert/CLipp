import React, { useCallback, useEffect, useRef, useState } from 'react'
import type { ClipsUpdatedEvent, ScreenPointPayload, VaultStatus } from '../../shared/types'

const DRAG_THRESHOLD_PX = 5

interface DragState {
  active: boolean
  pointerId: number | null
  startX: number
  startY: number
  isDragging: boolean
}

export function WidgetApp(): React.JSX.Element {
  const [isUnlocked, setIsUnlocked] = useState<boolean>(false)
  const [isPaused, setIsPaused] = useState<boolean>(false)
  const [draggingUi, setDraggingUi] = useState<boolean>(false)
  const [bounceKey, setBounceKey] = useState<number>(0)

  const dragRef = useRef<DragState>({
    active: false,
    pointerId: null,
    startX: 0,
    startY: 0,
    isDragging: false
  })
  const pendingPointRef = useRef<ScreenPointPayload | null>(null)
  const rafIdRef = useRef<number | null>(null)

  const triggerBounce = useCallback(() => {
    setBounceKey((k) => k + 1)
  }, [])

  useEffect(() => {
    let mounted = true

    const hydrate = async (): Promise<void> => {
      try {
        const [vaultStatus, settings] = await Promise.all([
          window.clipp.getVaultStatus(),
          window.clipp.getSettings()
        ])
        if (!mounted) return
        setIsUnlocked(vaultStatus.isUnlocked)
        setIsPaused(settings.pauseCapture)
      } catch (err) {
        console.error('[WidgetApp] Failed to hydrate initial status:', err)
      }
    }

    void hydrate()

    const unsubVault = window.clipp.onVaultStateChanged((status: VaultStatus) => {
      setIsUnlocked(status.isUnlocked)
    })

    const unsubSettings = window.clipp.onSettingsChanged((settings) => {
      setIsPaused(settings.pauseCapture)
    })

    const unsubClips = window.clipp.onClipsUpdated((event: ClipsUpdatedEvent) => {
      if (event.reason === 'captured' || event.reason === 'updated') {
        triggerBounce()
      }
    })

    return () => {
      mounted = false
      unsubVault()
      unsubSettings()
      unsubClips()
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current)
        rafIdRef.current = null
      }
    }
  }, [triggerBounce])

  const flushDragMove = (): void => {
    rafIdRef.current = null
    const point = pendingPointRef.current
    if (point && dragRef.current.isDragging) {
      pendingPointRef.current = null
      window.clipp.widgetDragMove(point)
    }
  }

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>): void => {
    if (e.button !== 0) {
      return
    }

    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)

    dragRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.screenX,
      startY: e.screenY,
      isDragging: false
    }

    window.clipp.widgetPointerDown({
      screenX: e.screenX,
      screenY: e.screenY
    })
  }

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>): void => {
    const state = dragRef.current
    if (!state.active || state.pointerId !== e.pointerId) {
      return
    }

    if (!state.isDragging) {
      const distance = Math.hypot(e.screenX - state.startX, e.screenY - state.startY)
      if (distance < DRAG_THRESHOLD_PX) {
        return
      }
      state.isDragging = true
      setDraggingUi(true)
    }

    pendingPointRef.current = {
      screenX: e.screenX,
      screenY: e.screenY
    }

    if (rafIdRef.current === null) {
      rafIdRef.current = requestAnimationFrame(flushDragMove)
    }
  }

  const finishPointerInteraction = (
    e: React.PointerEvent<HTMLButtonElement>,
    wasCancelled: boolean
  ): void => {
    const state = dragRef.current
    if (!state.active || state.pointerId !== e.pointerId) {
      return
    }

    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId)
    }

    if (rafIdRef.current !== null) {
      cancelAnimationFrame(rafIdRef.current)
      rafIdRef.current = null
    }
    pendingPointRef.current = null

    const wasDragging = state.isDragging
    dragRef.current = {
      active: false,
      pointerId: null,
      startX: 0,
      startY: 0,
      isDragging: false
    }
    setDraggingUi(false)

    if (wasDragging) {
      window.clipp.widgetDragEnd({
        screenX: e.screenX,
        screenY: e.screenY
      })
    } else if (!wasCancelled) {
      window.clipp.togglePopover()
    }
  }

  const handleContextMenu = (e: React.MouseEvent<HTMLButtonElement>): void => {
    e.preventDefault()
    window.clipp.hideWidget()
  }

  const statusTitle = !isUnlocked
    ? 'CLipp (Locked) • Click to unlock • Drag down to hide • Right-click to hide'
    : isPaused
      ? 'CLipp (Paused) • Click to open • Drag down to hide • Right-click to hide'
      : 'Click to open • Drag down to hide • Right-click to hide'

  return (
    <div className="w-screen h-screen flex items-center justify-center bg-transparent overflow-hidden select-none">
      <button
        type="button"
        aria-label={statusTitle}
        title={statusTitle}
        onMouseEnter={() => {
          if (!dragRef.current.isDragging) {
            triggerBounce()
          }
        }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={(e) => finishPointerInteraction(e, false)}
        onPointerCancel={(e) => finishPointerInteraction(e, true)}
        onContextMenu={handleContextMenu}
        className={[
          'relative flex items-center justify-center w-12 h-12 bg-transparent border-0 p-0',
          'transition-transform duration-150 ease-out focus:outline-none',
          draggingUi
            ? 'cursor-grabbing scale-105'
            : 'cursor-pointer hover:scale-105 active:scale-95'
        ].join(' ')}
      >
        {/* Crisp Light-Blue Message Speech Bubble SVG (no square shadow clipping inside 64x64) */}
        <svg
          viewBox="0 0 56 56"
          fill="none"
          aria-hidden="true"
          className="w-12 h-12 overflow-visible drop-shadow-[0_3px_6px_rgba(37,99,235,0.34)] pointer-events-none"
        >
          <defs>
            <linearGradient id="clippBubbleGrad" x1="6" y1="6" x2="50" y2="50" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#3B82F6" />
              <stop offset="100%" stopColor="#2563EB" />
            </linearGradient>
          </defs>
          <path
            d="M17 7h22c6.627 0 12 5.373 12 12v13c0 6.627-5.373 12-12 12H23.2l-8.1 5.9c-1.15.84-2.72-.18-2.42-1.57l1.22-5.65C8.76 41.04 5 36.88 5 32V19C5 12.373 10.373 7 17 7Z"
            fill="url(#clippBubbleGrad)"
          />
        </svg>

        {/* Staggered Bouncing "C" and "P" Letters */}
        <span
          key={bounceKey}
          aria-hidden="true"
          className="absolute inset-0 flex items-center justify-center pb-[5px] gap-[1.5px] pointer-events-none select-none"
        >
          <span
            className={[
              'inline-block text-[17px] font-extrabold leading-none tracking-tight text-white',
              bounceKey > 0 ? 'clipp-bounce-c' : ''
            ].join(' ')}
          >
            C
          </span>
          <span
            className={[
              'inline-block text-[17px] font-extrabold leading-none tracking-tight text-white',
              bounceKey > 0 ? 'clipp-bounce-p' : ''
            ].join(' ')}
          >
            P
          </span>
        </span>

        {/* Compact Status Badge (Locked = Rose, Paused = Amber) */}
        {!isUnlocked ? (
          <span
            aria-hidden="true"
            className="absolute top-0.5 right-0.5 flex items-center justify-center w-4 h-4 rounded-full bg-rose-500 text-white ring-2 ring-white shadow-sm pointer-events-none"
          >
            <svg viewBox="0 0 12 12" fill="none" className="w-2.5 h-2.5">
              <rect x="2.5" y="5.5" width="7" height="5" rx="1.2" fill="currentColor" />
              <path
                d="M4 5.5V4a2 2 0 1 1 4 0v1.5"
                stroke="currentColor"
                strokeWidth="1.3"
                strokeLinecap="round"
              />
            </svg>
          </span>
        ) : isPaused ? (
          <span
            aria-hidden="true"
            className="absolute top-1 right-1 w-3 h-3 rounded-full bg-amber-400 ring-2 ring-white shadow-sm pointer-events-none"
          />
        ) : null}
      </button>
    </div>
  )
}
