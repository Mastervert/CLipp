import { BrowserWindow, screen, type Display, type Rectangle } from 'electron'
import { IPC_CHANNELS } from '../../shared/ipc-channels'
import type { ScreenPointPayload, WidgetEdge, WidgetPosition } from '../../shared/types'
import type { SettingsRepository } from '../db/settings.repo'
import type { FocusTracker } from '../services/focus-tracker'
import {
  createDismissZoneWindow,
  DISMISS_ZONE_HEIGHT,
  DISMISS_ZONE_WIDTH
} from './dismiss-zone-window'
import { createPopoverWindow, POPOVER_HEIGHT, POPOVER_WIDTH } from './popover-window'
import { createWidgetWindow, WIDGET_SIZE } from './widget-window'

const EDGE_MARGIN = 12
const POPOVER_GAP = 10
const WORKAREA_PADDING = 8
const DISMISS_BOTTOM_MARGIN = 16
const DISMISS_HIT_PADDING = 14
const BLUR_CLOSE_COOLDOWN_MS = 200
const SNAP_DURATION_MS = 150
const SNAP_FRAME_MS = 16
const FULLSCREEN_POLL_MS = 1_500

export type PopoverToggleSource = 'widget' | 'shortcut' | 'tray'

export interface WindowManagerOptions {
  preloadPath: string
  settingsRepo: SettingsRepository
  focusTracker: FocusTracker
  registerTrustedWindow: (win: BrowserWindow) => void
  onWidgetVisibilityChanged?: () => void
}

function clamp(value: number, min: number, max: number): number {
  if (max < min) {
    return min
  }
  return Math.min(max, Math.max(min, value))
}

function easeOutCubic(t: number): number {
  const inv = 1 - clamp(t, 0, 1)
  return 1 - inv * inv * inv
}

export class WindowManager {
  private readonly preloadPath: string
  private readonly settingsRepo: SettingsRepository
  private readonly focusTracker: FocusTracker
  private readonly registerTrustedWindow: (win: BrowserWindow) => void
  private readonly onWidgetVisibilityChanged?: () => void

  private widgetWindow: BrowserWindow | null = null
  private popoverWindow: BrowserWindow | null = null
  private dismissZoneWindow: BrowserWindow | null = null

  private dragOffsetX = Math.round(WIDGET_SIZE / 2)
  private dragOffsetY = Math.round(WIDGET_SIZE / 2)
  private popoverWasVisibleAtPointerDown = false
  private lastBlurClosedAt = 0
  private isHoveringDismissZone = false

  private snapTimer: NodeJS.Timeout | null = null
  private fullscreenTimer: NodeJS.Timeout | null = null
  private isHiddenByFullscreen = false
  private isWidgetHiddenByUser = false
  private widgetReadyToShow = false

  private readonly handleDisplayChange = (): void => {
    this.reclampWidgetToValidDisplay()
  }

  constructor(options: WindowManagerOptions) {
    this.preloadPath = options.preloadPath
    this.settingsRepo = options.settingsRepo
    this.focusTracker = options.focusTracker
    this.registerTrustedWindow = options.registerTrustedWindow
    this.onWidgetVisibilityChanged = options.onWidgetVisibilityChanged
  }

  init(): void {
    if (this.widgetWindow || this.popoverWindow) {
      return
    }

    const widgetWin = createWidgetWindow(this.preloadPath)
    const popoverWin = createPopoverWindow(this.preloadPath)
    const dismissWin = createDismissZoneWindow(this.preloadPath)

    this.widgetWindow = widgetWin
    this.popoverWindow = popoverWin
    this.dismissZoneWindow = dismissWin

    this.registerTrustedWindow(widgetWin)
    this.registerTrustedWindow(popoverWin)
    this.registerTrustedWindow(dismissWin)

    // Restore persisted position (falling back to primary display if disconnected)
    this.applySavedWidgetPosition()

    widgetWin.once('ready-to-show', () => {
      this.widgetReadyToShow = true
      if (!this.isHiddenByFullscreen && !this.isWidgetHiddenByUser && !widgetWin.isDestroyed()) {
        widgetWin.showInactive()
      }
    })

    // Click-outside closes popover immediately and stamps cooldown for race-free widget toggle
    popoverWin.on('blur', () => {
      if (!popoverWin.isDestroyed() && popoverWin.isVisible()) {
        popoverWin.hide()
        this.lastBlurClosedAt = Date.now()
      }
    })

    // Patch #4 (Multi-Monitor Safety): re-clamp widget when monitors disconnect or DPI/layout changes
    screen.on('display-removed', this.handleDisplayChange)
    screen.on('display-metrics-changed', this.handleDisplayChange)

    this.startFullscreenMonitor()
  }

  destroy(): void {
    this.cancelSnapAnimation()

    if (this.fullscreenTimer) {
      clearInterval(this.fullscreenTimer)
      this.fullscreenTimer = null
    }

    screen.removeListener('display-removed', this.handleDisplayChange)
    screen.removeListener('display-metrics-changed', this.handleDisplayChange)

    if (this.dismissZoneWindow && !this.dismissZoneWindow.isDestroyed()) {
      this.dismissZoneWindow.destroy()
    }
    this.dismissZoneWindow = null

    if (this.popoverWindow && !this.popoverWindow.isDestroyed()) {
      this.popoverWindow.destroy()
    }
    this.popoverWindow = null

    if (this.widgetWindow && !this.widgetWindow.isDestroyed()) {
      this.widgetWindow.destroy()
    }
    this.widgetWindow = null
  }

  isPopoverVisible(): boolean {
    return Boolean(
      this.popoverWindow && !this.popoverWindow.isDestroyed() && this.popoverWindow.isVisible()
    )
  }

  isWidgetHidden(): boolean {
    return this.isWidgetHiddenByUser
  }

  private isWidgetVisible(): boolean {
    return Boolean(
      this.widgetWindow && !this.widgetWindow.isDestroyed() && this.widgetWindow.isVisible()
    )
  }

  hideWidgetByUser(): void {
    this.cancelSnapAnimation()
    this.hideDismissZone()
    this.isWidgetHiddenByUser = true
    if (this.widgetWindow && !this.widgetWindow.isDestroyed()) {
      this.widgetWindow.hide()
    }
    this.onWidgetVisibilityChanged?.()
  }

  showWidgetByUser(): void {
    this.isWidgetHiddenByUser = false
    this.applySavedWidgetPosition()
    if (
      this.widgetReadyToShow &&
      !this.isHiddenByFullscreen &&
      this.widgetWindow &&
      !this.widgetWindow.isDestroyed()
    ) {
      this.widgetWindow.showInactive()
    }
    this.onWidgetVisibilityChanged?.()
  }

  toggleWidgetVisibility(): void {
    if (this.isWidgetHiddenByUser) {
      this.showWidgetByUser()
    } else {
      this.hideWidgetByUser()
    }
  }

  /**
   * Patch #4 (Multi-Monitor Safety): resolves saved displayId or falls back to primary display.
   */
  private resolveDisplay(displayId: number | null): Display {
    if (displayId !== null) {
      const match = screen.getAllDisplays().find((d) => d.id === displayId)
      if (match) {
        return match
      }
    }
    return screen.getPrimaryDisplay()
  }

  private computeSnappedBounds(edge: WidgetEdge, yRatio: number, workArea: Rectangle): Rectangle {
    const x =
      edge === 'left'
        ? workArea.x + EDGE_MARGIN
        : workArea.x + workArea.width - WIDGET_SIZE - EDGE_MARGIN

    const minY = workArea.y + EDGE_MARGIN
    const maxY = Math.max(minY, workArea.y + workArea.height - WIDGET_SIZE - EDGE_MARGIN)
    const y = Math.round(minY + clamp(yRatio, 0, 1) * (maxY - minY))

    return { x, y, width: WIDGET_SIZE, height: WIDGET_SIZE }
  }

  private applySavedWidgetPosition(): void {
    if (!this.widgetWindow || this.widgetWindow.isDestroyed()) {
      return
    }

    const { widgetPosition } = this.settingsRepo.getAllSettings()
    const display = this.resolveDisplay(widgetPosition.displayId)
    const bounds = this.computeSnappedBounds(
      widgetPosition.edge,
      widgetPosition.yRatio,
      display.workArea
    )

    this.widgetWindow.setBounds(bounds)
  }

  private reclampWidgetToValidDisplay(): void {
    if (!this.widgetWindow || this.widgetWindow.isDestroyed()) {
      return
    }

    this.cancelSnapAnimation()
    this.applySavedWidgetPosition()

    if (this.isPopoverVisible()) {
      this.positionPopover()
    }
  }

  private cancelSnapAnimation(): void {
    if (this.snapTimer) {
      clearInterval(this.snapTimer)
      this.snapTimer = null
    }
  }

  // ============================================================================
  // Dismiss Zone Helpers (Drag-Down-to-Hide)
  // ============================================================================
  private getDismissZoneBounds(workArea: Rectangle): Rectangle {
    return {
      x: Math.round(workArea.x + (workArea.width - DISMISS_ZONE_WIDTH) / 2),
      y: Math.round(workArea.y + workArea.height - DISMISS_ZONE_HEIGHT - DISMISS_BOTTOM_MARGIN),
      width: DISMISS_ZONE_WIDTH,
      height: DISMISS_ZONE_HEIGHT
    }
  }

  private isPointInsideDismissZone(x: number, y: number, zone: Rectangle): boolean {
    return (
      x >= zone.x - DISMISS_HIT_PADDING &&
      x <= zone.x + zone.width + DISMISS_HIT_PADDING &&
      y >= zone.y - DISMISS_HIT_PADDING &&
      y <= zone.y + zone.height + DISMISS_HIT_PADDING
    )
  }

  private setDismissHoverState(hovering: boolean): void {
    if (this.isHoveringDismissZone === hovering) {
      return
    }
    this.isHoveringDismissZone = hovering
    if (
      this.dismissZoneWindow &&
      !this.dismissZoneWindow.isDestroyed() &&
      !this.dismissZoneWindow.webContents.isDestroyed()
    ) {
      this.dismissZoneWindow.webContents.send(IPC_CHANNELS.DISMISS_HOVER_CHANGED, hovering)
    }
  }

  private showDismissZoneOnDisplay(workArea: Rectangle): Rectangle {
    const zoneBounds = this.getDismissZoneBounds(workArea)
    if (this.dismissZoneWindow && !this.dismissZoneWindow.isDestroyed()) {
      this.dismissZoneWindow.setBounds(zoneBounds)
      if (!this.dismissZoneWindow.isVisible()) {
        this.dismissZoneWindow.showInactive()
      }
    }
    return zoneBounds
  }

  private hideDismissZone(): void {
    this.setDismissHoverState(false)
    if (
      this.dismissZoneWindow &&
      !this.dismissZoneWindow.isDestroyed() &&
      this.dismissZoneWindow.isVisible()
    ) {
      this.dismissZoneWindow.hide()
    }
  }

  // ============================================================================
  // Widget Drag, Dismiss Zone & Edge-Snapping Protocol
  // ============================================================================
  handleWidgetPointerDown(point: ScreenPointPayload): void {
    if (!this.widgetWindow || this.widgetWindow.isDestroyed()) {
      return
    }

    this.cancelSnapAnimation()
    this.popoverWasVisibleAtPointerDown = this.isPopoverVisible()

    const bounds = this.widgetWindow.getBounds()
    this.dragOffsetX = clamp(point.screenX - bounds.x, 0, WIDGET_SIZE)
    this.dragOffsetY = clamp(point.screenY - bounds.y, 0, WIDGET_SIZE)
  }

  handleWidgetDragMove(point: ScreenPointPayload): void {
    if (!this.widgetWindow || this.widgetWindow.isDestroyed()) {
      return
    }

    this.cancelSnapAnimation()

    if (this.isPopoverVisible()) {
      this.hidePopover()
    }

    const display = screen.getDisplayNearestPoint({ x: point.screenX, y: point.screenY })
    const workArea = display.workArea

    const nextX = Math.round(point.screenX - this.dragOffsetX)
    const minY = workArea.y + WORKAREA_PADDING
    const maxY = Math.max(minY, workArea.y + workArea.height - WIDGET_SIZE - WORKAREA_PADDING)
    const nextY = clamp(Math.round(point.screenY - this.dragOffsetY), minY, maxY)

    // Explicit setBounds with fixed width/height avoids Windows mixed-DPI scaling drift
    this.widgetWindow.setBounds({
      x: nextX,
      y: nextY,
      width: WIDGET_SIZE,
      height: WIDGET_SIZE
    })

    // Show bottom-center dismiss zone while dragging and highlight on hover
    const zoneBounds = this.showDismissZoneOnDisplay(workArea)
    const widgetCenterX = nextX + WIDGET_SIZE / 2
    const widgetCenterY = nextY + WIDGET_SIZE / 2
    const hovering =
      this.isPointInsideDismissZone(widgetCenterX, widgetCenterY, zoneBounds) ||
      this.isPointInsideDismissZone(point.screenX, point.screenY, zoneBounds)
    this.setDismissHoverState(hovering)
  }

  handleWidgetDragEnd(point: ScreenPointPayload): void {
    if (!this.widgetWindow || this.widgetWindow.isDestroyed()) {
      this.hideDismissZone()
      return
    }

    this.cancelSnapAnimation()
    this.popoverWasVisibleAtPointerDown = false

    const display = screen.getDisplayNearestPoint({ x: point.screenX, y: point.screenY })
    const workArea = display.workArea
    const startBounds = this.widgetWindow.getBounds()
    const zoneBounds = this.getDismissZoneBounds(workArea)

    const widgetCenterX = startBounds.x + WIDGET_SIZE / 2
    const widgetCenterY = startBounds.y + WIDGET_SIZE / 2
    const droppedInDismissZone =
      this.isHoveringDismissZone ||
      this.isPointInsideDismissZone(widgetCenterX, widgetCenterY, zoneBounds) ||
      this.isPointInsideDismissZone(point.screenX, point.screenY, zoneBounds)

    this.hideDismissZone()

    if (droppedInDismissZone) {
      // Hide widget while keeping CLipp running in the System Tray (preserving last snapped position)
      this.hideWidgetByUser()
      return
    }

    const midX = workArea.x + workArea.width / 2
    const edge: WidgetEdge = widgetCenterX < midX ? 'left' : 'right'

    const targetX =
      edge === 'left'
        ? workArea.x + EDGE_MARGIN
        : workArea.x + workArea.width - WIDGET_SIZE - EDGE_MARGIN

    const minY = workArea.y + EDGE_MARGIN
    const maxY = Math.max(minY, workArea.y + workArea.height - WIDGET_SIZE - EDGE_MARGIN)
    const targetY = clamp(startBounds.y, minY, maxY)

    const ySpan = maxY - minY
    const yRatio = ySpan > 0 ? clamp((targetY - minY) / ySpan, 0, 1) : 0.5

    const positionToSave: WidgetPosition = {
      edge,
      yRatio,
      displayId: display.id
    }
    this.settingsRepo.saveWidgetPosition(positionToSave)

    this.animateWidgetBounds(startBounds.x, startBounds.y, targetX, targetY)
  }

  private animateWidgetBounds(
    startX: number,
    startY: number,
    targetX: number,
    targetY: number
  ): void {
    const win = this.widgetWindow
    if (!win || win.isDestroyed()) {
      return
    }

    if (startX === targetX && startY === targetY) {
      win.setBounds({ x: targetX, y: targetY, width: WIDGET_SIZE, height: WIDGET_SIZE })
      return
    }

    const startedAt = Date.now()
    this.snapTimer = setInterval(() => {
      if (!this.widgetWindow || this.widgetWindow.isDestroyed()) {
        this.cancelSnapAnimation()
        return
      }

      const elapsed = Date.now() - startedAt
      const progress = clamp(elapsed / SNAP_DURATION_MS, 0, 1)
      const eased = easeOutCubic(progress)

      const x = Math.round(startX + (targetX - startX) * eased)
      const y = Math.round(startY + (targetY - startY) * eased)

      this.widgetWindow.setBounds({
        x,
        y,
        width: WIDGET_SIZE,
        height: WIDGET_SIZE
      })

      if (progress >= 1) {
        this.cancelSnapAnimation()
      }
    }, SNAP_FRAME_MS)
  }

  // ============================================================================
  // Popover Positioning, Race-Free Toggle & Focus Capture
  // ============================================================================
  private positionPopover(): void {
    if (!this.popoverWindow || this.popoverWindow.isDestroyed()) {
      return
    }

    let x: number
    let y: number

    if (this.isWidgetVisible() && this.widgetWindow) {
      const widgetBounds = this.widgetWindow.getBounds()
      const display = screen.getDisplayMatching(widgetBounds)
      const workArea = display.workArea

      const widgetCenterX = widgetBounds.x + WIDGET_SIZE / 2
      const displayMidX = workArea.x + workArea.width / 2
      const openToLeft = widgetCenterX >= displayMidX

      const rawX = openToLeft
        ? widgetBounds.x - POPOVER_WIDTH - POPOVER_GAP
        : widgetBounds.x + WIDGET_SIZE + POPOVER_GAP
      const rawY = widgetBounds.y - Math.round((POPOVER_HEIGHT - WIDGET_SIZE) / 2)

      x = clamp(
        rawX,
        workArea.x + WORKAREA_PADDING,
        workArea.x + workArea.width - POPOVER_WIDTH - WORKAREA_PADDING
      )
      y = clamp(
        rawY,
        workArea.y + WORKAREA_PADDING,
        workArea.y + workArea.height - POPOVER_HEIGHT - WORKAREA_PADDING
      )
    } else {
      const cursorPoint = screen.getCursorScreenPoint()
      const workArea = screen.getDisplayNearestPoint(cursorPoint).workArea
      x = Math.round(workArea.x + (workArea.width - POPOVER_WIDTH) / 2)
      y = Math.round(workArea.y + (workArea.height - POPOVER_HEIGHT) / 2)
    }

    this.popoverWindow.setBounds({
      x,
      y,
      width: POPOVER_WIDTH,
      height: POPOVER_HEIGHT
    })
  }

  openPopover(): void {
    if (!this.popoverWindow || this.popoverWindow.isDestroyed()) {
      return
    }

    // Snapshot external foreground HWND before CLipp takes focus
    this.focusTracker.captureForegroundWindow()

    this.positionPopover()
    this.popoverWindow.show()
    this.popoverWindow.focus()

    if (!this.popoverWindow.webContents.isDestroyed()) {
      this.popoverWindow.webContents.send(IPC_CHANNELS.POPOVER_OPENED)
    }
  }

  hidePopover(): void {
    if (this.popoverWindow && !this.popoverWindow.isDestroyed() && this.popoverWindow.isVisible()) {
      this.popoverWindow.hide()
    }
  }

  togglePopover(source: PopoverToggleSource = 'widget'): void {
    if (this.isPopoverVisible()) {
      this.popoverWasVisibleAtPointerDown = false
      this.hidePopover()
      return
    }

    // Prevent click-on-widget from reopening a popover that just closed on blur
    if (source === 'widget') {
      const withinBlurCooldown = Date.now() - this.lastBlurClosedAt < BLUR_CLOSE_COOLDOWN_MS
      if (this.popoverWasVisibleAtPointerDown || withinBlurCooldown) {
        this.popoverWasVisibleAtPointerDown = false
        return
      }
    }

    this.popoverWasVisibleAtPointerDown = false
    this.openPopover()
  }

  // ============================================================================
  // Fullscreen Auto-Hide Monitor
  // ============================================================================
  private startFullscreenMonitor(): void {
    if (this.fullscreenTimer) {
      return
    }

    this.fullscreenTimer = setInterval(() => {
      this.syncFullscreenVisibility()
    }, FULLSCREEN_POLL_MS)
  }

  syncFullscreenVisibility(): void {
    if (!this.widgetWindow || this.widgetWindow.isDestroyed()) {
      return
    }

    // Never unhide a widget that the user explicitly dismissed to tray
    if (this.isWidgetHiddenByUser) {
      return
    }

    const { hideOnFullscreen } = this.settingsRepo.getAllSettings()

    if (!hideOnFullscreen) {
      if (this.isHiddenByFullscreen) {
        this.isHiddenByFullscreen = false
        if (this.widgetReadyToShow) {
          this.widgetWindow.showInactive()
        }
      }
      return
    }

    // Do not hide while the user is actively interacting with the popover
    if (this.isPopoverVisible()) {
      return
    }

    const fullscreenActive = this.focusTracker.isForegroundFullscreen()

    if (fullscreenActive && !this.isHiddenByFullscreen) {
      this.isHiddenByFullscreen = true
      this.widgetWindow.hide()
    } else if (!fullscreenActive && this.isHiddenByFullscreen) {
      this.isHiddenByFullscreen = false
      if (this.widgetReadyToShow) {
        this.widgetWindow.showInactive()
      }
    }
  }
}
