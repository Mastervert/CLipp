import path from 'node:path'
import { app, BrowserWindow } from 'electron'

export const POPOVER_WIDTH = 380
export const POPOVER_HEIGHT = 500

export function createPopoverWindow(preloadPath: string): BrowserWindow {
  const win = new BrowserWindow({
    width: POPOVER_WIDTH,
    height: POPOVER_HEIGHT,
    frame: false,
    transparent: true,
    hasShadow: false,
    skipTaskbar: true,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    focusable: true,
    show: false,
    alwaysOnTop: true,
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

  const devServerUrl = !app.isPackaged ? process.env.ELECTRON_RENDERER_URL : undefined
  if (devServerUrl) {
    void win.loadURL(`${devServerUrl}/popover.html`)
  } else {
    void win.loadFile(path.join(__dirname, '../renderer/popover.html'))
  }

  return win
}
