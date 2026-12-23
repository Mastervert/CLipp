import path from 'node:path'
import { app, BrowserWindow } from 'electron'

export const DISMISS_ZONE_WIDTH = 220
export const DISMISS_ZONE_HEIGHT = 72

export function createDismissZoneWindow(preloadPath: string): BrowserWindow {
  const win = new BrowserWindow({
    width: DISMISS_ZONE_WIDTH,
    height: DISMISS_ZONE_HEIGHT,
    frame: false,
    transparent: true,
    hasShadow: false,
    skipTaskbar: true,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    focusable: false,
    show: false,
    alwaysOnTop: true,
    type: 'toolbar',
    backgroundColor: '#00000000',
    webPreferences: {
      preload: preloadPath,
      contextIsolation: true,
      nodeIntegration: false,
      nodeIntegrationInWorker: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      spellcheck: false
    }
  })

  win.setAlwaysOnTop(true, 'screen-saver')
  win.setIgnoreMouseEvents(true)
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: false })

  const devServerUrl = !app.isPackaged ? process.env.ELECTRON_RENDERER_URL : undefined
  if (devServerUrl) {
    void win.loadURL(`${devServerUrl}/dismiss.html`)
  } else {
    void win.loadFile(path.join(__dirname, '../renderer/dismiss.html'))
  }

  return win
}
