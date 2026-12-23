import path from 'node:path'
import { app, BrowserWindow } from 'electron'

export const WIDGET_SIZE = 64

export function createWidgetWindow(preloadPath: string): BrowserWindow {
  const win = new BrowserWindow({
    width: WIDGET_SIZE,
    height: WIDGET_SIZE,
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
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: false })

  const devServerUrl = !app.isPackaged ? process.env.ELECTRON_RENDERER_URL : undefined
  if (devServerUrl) {
    void win.loadURL(`${devServerUrl}/widget.html`)
  } else {
    void win.loadFile(path.join(__dirname, '../renderer/widget.html'))
  }

  return win
}
