import fs from 'node:fs'
import path from 'node:path'
import { app, Menu, nativeImage, Tray, type NativeImage } from 'electron'

export interface TrayCallbacks {
  getIsPaused: () => boolean
  getIsVaultInitialized: () => boolean
  getIsVaultUnlocked: () => boolean
  getIsWidgetHidden: () => boolean
  onTogglePopover: () => void
  onToggleWidgetVisibility: () => void
  onLockVault: () => void
  onTogglePauseCapture: () => void
  onOpenSettings: () => void
  onQuit: () => void
}

export function resolveAssetIconPath(): string {
  const candidates = [
    path.join(process.resourcesPath, 'assets', 'icon.png'),
    path.resolve(app.getAppPath(), 'assets', 'icon.png'),
    path.resolve(__dirname, '../../assets/icon.png')
  ]

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate
    }
  }

  return path.resolve(app.getAppPath(), 'assets', 'icon.png')
}

function loadTrayIcon(): NativeImage {
  const iconPath = resolveAssetIconPath()
  const img = nativeImage.createFromPath(iconPath)
  if (img.isEmpty()) {
    return img
  }
  return img.resize({ width: 32, height: 32, quality: 'best' })
}

export class TrayManager {
  private readonly callbacks: TrayCallbacks
  private tray: Tray | null = null

  constructor(callbacks: TrayCallbacks) {
    this.callbacks = callbacks
  }

  init(): void {
    if (this.tray) {
      return
    }

    const icon = loadTrayIcon()
    this.tray = new Tray(icon)
    this.tray.setToolTip('CLipp — Secure Clipboard Manager')

    this.tray.on('click', () => {
      this.callbacks.onTogglePopover()
    })

    this.refreshMenu()
  }

  refreshMenu(): void {
    if (!this.tray) {
      return
    }

    const isPaused = this.callbacks.getIsPaused()
    const isInitialized = this.callbacks.getIsVaultInitialized()
    const isUnlocked = this.callbacks.getIsVaultUnlocked()
    const isWidgetHidden = this.callbacks.getIsWidgetHidden()

    const vaultLabel = !isInitialized
      ? 'Vault: Setup Required'
      : isUnlocked
        ? 'Lock Vault'
        : 'Vault Locked'

    const pauseLabel = isPaused ? 'Resume Clipboard Capture' : 'Pause Clipboard Capture'
    const widgetLabel = isWidgetHidden ? 'Show Floating Icon' : 'Hide Floating Icon'

    const contextMenu = Menu.buildFromTemplate([
      {
        label: 'Open / Toggle CLipp',
        accelerator: 'CommandOrControl+Shift+V',
        click: () => this.callbacks.onTogglePopover()
      },
      {
        label: widgetLabel,
        click: () => this.callbacks.onToggleWidgetVisibility()
      },
      { type: 'separator' },
      {
        label: vaultLabel,
        enabled: isInitialized && isUnlocked,
        click: () => this.callbacks.onLockVault()
      },
      {
        label: pauseLabel,
        enabled: isUnlocked,
        click: () => this.callbacks.onTogglePauseCapture()
      },
      {
        label: 'Settings',
        click: () => this.callbacks.onOpenSettings()
      },
      { type: 'separator' },
      {
        label: 'Quit CLipp',
        click: () => this.callbacks.onQuit()
      }
    ])

    this.tray.setContextMenu(contextMenu)
    this.tray.setToolTip(
      !isUnlocked
        ? 'CLipp (Locked)'
        : isPaused
          ? 'CLipp (Capture Paused)'
          : 'CLipp — Secure Clipboard Manager'
    )
  }

  destroy(): void {
    if (this.tray) {
      this.tray.destroy()
      this.tray = null
    }
  }
}
