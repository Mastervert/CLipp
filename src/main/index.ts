import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  app,
  BrowserWindow,
  session,
  type IpcMainEvent,
  type IpcMainInvokeEvent,
  type WebContents
} from 'electron'
import { IPC_CHANNELS } from '../shared/ipc-channels'
import type { AppSettings, ClipsUpdatedEvent, VaultStatus } from '../shared/types'
import { closeDatabase, initDatabase } from './db/database'
import { ClipsRepository } from './db/clips.repo'
import { FoldersRepository } from './db/folders.repo'
import { SettingsRepository } from './db/settings.repo'
import { registerIpcHandlers, type WindowControlHooks } from './ipc/ipc-handlers'
import { CryptoVault } from './security/crypto-vault'
import { AutoLockService } from './services/auto-lock'
import { CleanupEngine } from './services/cleanup-engine'
import { ClipboardWatcher } from './services/clipboard-watcher'
import { FocusTracker } from './services/focus-tracker'
import { ShortcutManager } from './system/shortcuts'
import { TrayManager } from './system/tray'
import { WindowManager } from './windows/window-manager'

/**
 * Registry of WebContents IDs created exclusively for trusted CLipp windows
 * (widgetWindow, popoverWindow, and dismissZoneWindow).
 */
const trustedWebContentsIds = new Set<number>()
const trustedWindows = new Set<BrowserWindow>()

let clipsRepo: ClipsRepository | null = null
let foldersRepo: FoldersRepository | null = null
let settingsRepo: SettingsRepository | null = null
let cryptoVault: CryptoVault | null = null
let clipboardWatcher: ClipboardWatcher | null = null
let cleanupEngine: CleanupEngine | null = null
let autoLockService: AutoLockService | null = null
let focusTracker: FocusTracker | null = null
let trayManager: TrayManager | null = null
let shortcutManager: ShortcutManager | null = null
let windowManager: WindowManager | null = null
let windowHooks: WindowControlHooks = {}

export function registerTrustedWindow(win: BrowserWindow): void {
  const id = win.webContents.id
  trustedWebContentsIds.add(id)
  trustedWindows.add(win)
  win.on('closed', () => {
    trustedWebContentsIds.delete(id)
    trustedWindows.delete(win)
  })
}

export function setWindowControlHooks(hooks: WindowControlHooks): void {
  windowHooks = hooks
}

export function getSecurePreloadPath(): string {
  return path.join(__dirname, '../preload/index.cjs')
}

export function broadcastToTrustedWindows(channel: string, payload?: unknown): void {
  for (const win of trustedWindows) {
    if (!win.isDestroyed() && !win.webContents.isDestroyed()) {
      if (payload === undefined) {
        win.webContents.send(channel)
      } else {
        win.webContents.send(channel, payload)
      }
    }
  }
}

function syncLaunchAtLogin(openAtLogin: boolean): void {
  // Never register dev electron.exe into Windows startup items
  if (!app.isPackaged) {
    return
  }
  try {
    app.setLoginItemSettings({
      openAtLogin,
      path: process.execPath
    })
  } catch (err) {
    console.error('[Main] Failed to update Windows login item setting:', err)
  }
}

/**
 * Verifies that an incoming IPC message originated from the top-level mainFrame
 * of a registered CLipp BrowserWindow loaded from our local bundle (or dev server).
 */
export function assertTrustedSender(event: IpcMainInvokeEvent | IpcMainEvent): void {
  const sender = event.sender
  const senderFrame = event.senderFrame

  if (!sender || sender.isDestroyed() || !senderFrame) {
    throw new Error('Security violation: missing or destroyed IPC sender.')
  }

  // Strictly block iframes / subframes from invoking any IPC channel
  if (senderFrame !== sender.mainFrame) {
    throw new Error('Security violation: IPC calls from subframes are prohibited.')
  }

  if (!trustedWebContentsIds.has(sender.id)) {
    throw new Error(`Security violation: unregistered WebContents ID (${sender.id}).`)
  }

  const rawUrl = senderFrame.url
  let parsedUrl: URL
  try {
    parsedUrl = new URL(rawUrl)
  } catch {
    throw new Error('Security violation: malformed sender frame URL.')
  }

  const devServerUrl = !app.isPackaged ? process.env.ELECTRON_RENDERER_URL : undefined
  if (devServerUrl) {
    const allowedOrigin = new URL(devServerUrl).origin
    if (parsedUrl.origin !== allowedOrigin) {
      throw new Error(`Security violation: unexpected dev sender origin "${parsedUrl.origin}".`)
    }
    return
  }

  if (parsedUrl.protocol !== 'file:') {
    throw new Error(`Security violation: disallowed sender protocol "${parsedUrl.protocol}".`)
  }

  const rendererRoot = path.resolve(__dirname, '../renderer')
  const senderFilePath = path.resolve(fileURLToPath(parsedUrl))
  const relative = path.relative(rendererRoot, senderFilePath)

  if (relative.startsWith('..') || path.isAbsolute(relative)) {
    throw new Error('Security violation: sender file path is outside the trusted renderer bundle.')
  }
}

function buildContentSecurityPolicy(): string {
  const devServerUrl = !app.isPackaged ? process.env.ELECTRON_RENDERER_URL : undefined
  if (devServerUrl) {
    const devOrigin = new URL(devServerUrl).origin
    const wsOrigin = devOrigin.replace(/^http/, 'ws')
    return [
      "default-src 'none'",
      `script-src 'self' 'unsafe-inline' ${devOrigin}`,
      `style-src 'self' 'unsafe-inline' ${devOrigin}`,
      `img-src 'self' data: ${devOrigin}`,
      `font-src 'self' ${devOrigin}`,
      `connect-src 'self' ${devOrigin} ${wsOrigin}`,
      "object-src 'none'",
      "base-uri 'none'",
      "form-action 'none'",
      "frame-ancestors 'none'"
    ].join('; ')
  }

  return [
    "default-src 'none'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self'",
    "connect-src 'none'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'"
  ].join('; ')
}

function enforceSessionSecurityHeaders(): void {
  const cspHeader = buildContentSecurityPolicy()

  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    callback({
      responseHeaders: {
        ...details.responseHeaders,
        'Content-Security-Policy': [cspHeader],
        'X-Content-Type-Options': ['nosniff'],
        'X-Frame-Options': ['DENY']
      }
    })
  })

  // Deny all permission requests (camera, mic, geolocation, notifications, etc.)
  session.defaultSession.setPermissionRequestHandler((_webContents, _permission, callback) => {
    callback(false)
  })
}

function lockDownWebContents(contents: WebContents): void {
  // Block all window.open / target="_blank" popups
  contents.setWindowOpenHandler(() => ({ action: 'deny' }))

  // Block top-level and subframe navigation away from the initial bundle URL
  contents.on('will-navigate', (event) => {
    event.preventDefault()
  })

  // Block <webview> tag attachment
  contents.on('will-attach-webview', (event) => {
    event.preventDefault()
  })
}

const gotSingleInstanceLock = app.requestSingleInstanceLock()

if (!gotSingleInstanceLock) {
  app.quit()
} else {
  app.on('web-contents-created', (_event, contents) => {
    lockDownWebContents(contents)
  })

  app.on('second-instance', () => {
    windowManager?.openPopover()
  })

  app.whenReady().then(() => {
    enforceSessionSecurityHeaders()

    const db = initDatabase()
    settingsRepo = new SettingsRepository(db)

    cryptoVault = new CryptoVault(db, settingsRepo, () => {
      clipsRepo?.clearClips(true)
      foldersRepo?.clearAllFolders()
    })

    clipsRepo = new ClipsRepository(db, cryptoVault)
    foldersRepo = new FoldersRepository(db, cryptoVault)
    focusTracker = new FocusTracker()

    const initialSettings = settingsRepo.getAllSettings()
    syncLaunchAtLogin(initialSettings.launchAtLogin)

    const broadcastClipsUpdated = (payload: ClipsUpdatedEvent): void => {
      broadcastToTrustedWindows(IPC_CHANNELS.CLIPS_UPDATED, payload)
    }

    const broadcastFoldersUpdated = (): void => {
      broadcastToTrustedWindows(IPC_CHANNELS.FOLDERS_UPDATED)
    }

    const broadcastSettingsChanged = (settings: AppSettings): void => {
      windowManager?.syncFullscreenVisibility()
      broadcastToTrustedWindows(IPC_CHANNELS.SETTINGS_CHANGED, settings)
    }

    const broadcastVaultStateChanged = (status: VaultStatus): void => {
      broadcastToTrustedWindows(IPC_CHANNELS.VAULT_STATE_CHANGED, status)
    }

    clipboardWatcher = new ClipboardWatcher({
      clipsRepo,
      vault: cryptoVault,
      initialPaused: initialSettings.pauseCapture,
      onClipCaptured: () => {
        broadcastClipsUpdated({ reason: 'captured' })
      }
    })

    cleanupEngine = new CleanupEngine({
      clipsRepo,
      settingsRepo,
      onClipsCleaned: () => {
        broadcastClipsUpdated({ reason: 'cleaned' })
      }
    })

    autoLockService = new AutoLockService({
      vault: cryptoVault,
      settingsRepo,
      onAutoLocked: () => {
        trayManager?.refreshMenu()
        if (cryptoVault) {
          broadcastVaultStateChanged(cryptoVault.getStatus())
        }
      }
    })

    windowManager = new WindowManager({
      preloadPath: getSecurePreloadPath(),
      settingsRepo,
      focusTracker,
      registerTrustedWindow,
      onWidgetVisibilityChanged: () => {
        trayManager?.refreshMenu()
      }
    })

    setWindowControlHooks({
      onWidgetPointerDown: (point) => windowManager?.handleWidgetPointerDown(point),
      onWidgetDragMove: (point) => windowManager?.handleWidgetDragMove(point),
      onWidgetDragEnd: (point) => windowManager?.handleWidgetDragEnd(point),
      onTogglePopover: () => windowManager?.togglePopover('widget'),
      onHideWidget: () => windowManager?.hideWidgetByUser(),
      onHidePopover: () => windowManager?.hidePopover()
    })

    trayManager = new TrayManager({
      getIsPaused: () => clipboardWatcher?.isPaused() ?? false,
      getIsVaultInitialized: () => cryptoVault?.isInitialized() ?? false,
      getIsVaultUnlocked: () => cryptoVault?.isUnlocked() ?? false,
      getIsWidgetHidden: () => windowManager?.isWidgetHidden() ?? false,
      onTogglePopover: () => {
        windowManager?.togglePopover('tray')
      },
      onToggleWidgetVisibility: () => {
        windowManager?.toggleWidgetVisibility()
      },
      onLockVault: () => {
        if (cryptoVault) {
          const status = cryptoVault.lock()
          trayManager?.refreshMenu()
          broadcastVaultStateChanged(status)
        }
      },
      onTogglePauseCapture: () => {
        if (!cryptoVault?.isUnlocked() || !settingsRepo || !clipboardWatcher) {
          return
        }
        const nextPaused = !clipboardWatcher.isPaused()
        const updated = settingsRepo.updateSetting({
          key: 'pause_capture',
          value: nextPaused
        })
        clipboardWatcher.setPaused(nextPaused)
        trayManager?.refreshMenu()
        broadcastSettingsChanged(updated)
      },
      onOpenSettings: () => {
        windowManager?.openPopover()
      },
      onQuit: () => {
        app.quit()
      }
    })

    shortcutManager = new ShortcutManager()

    registerIpcHandlers({
      assertTrustedSender,
      clipsRepo,
      foldersRepo,
      settingsRepo,
      vault: cryptoVault,
      clipboardWatcher,
      cleanupEngine,
      focusTracker,
      broadcastClipsUpdated,
      broadcastFoldersUpdated,
      broadcastSettingsChanged,
      broadcastVaultStateChanged,
      onTrayStateChanged: () => trayManager?.refreshMenu(),
      onLaunchAtLoginChanged: syncLaunchAtLogin,
      getWindowHooks: () => windowHooks
    })

    windowManager.init()
    trayManager.init()
    shortcutManager.register(() => {
      windowManager?.togglePopover('shortcut')
    })
    cleanupEngine.start()
    autoLockService.start()
    clipboardWatcher.start()
  })

  app.on('window-all-closed', () => {
    // Background utility on Windows; only explicit Quit exits.
  })

  app.on('will-quit', () => {
    shortcutManager?.unregisterAll()
    autoLockService?.stop()
    clipboardWatcher?.stop()
    cleanupEngine?.stop()
    cryptoVault?.lock()
    windowManager?.destroy()
    trayManager?.destroy()
    closeDatabase()
  })
}
