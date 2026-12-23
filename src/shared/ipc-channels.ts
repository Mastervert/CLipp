/**
 * Strictly whitelisted IPC channels shared across Main, Preload, and Renderer.
 * Frozen at runtime to prevent mutation.
 */
export const IPC_CHANNELS = Object.freeze({
  // Renderer -> Main (ipcRenderer.invoke / ipcMain.handle)
  CLIPS_QUERY: 'clips:query',
  CLIPS_COPY: 'clips:copy',
  CLIPS_TOGGLE_PIN: 'clips:toggle-pin',
  CLIPS_RENAME: 'clips:rename',
  CLIPS_SET_FOLDER: 'clips:set-folder',
  CLIPS_DELETE: 'clips:delete',
  CLIPS_CLEAR_ALL: 'clips:clear-all',
  CLIPS_OPEN_LINK: 'clips:open-link',

  FOLDERS_LIST: 'folders:list',
  FOLDERS_CREATE: 'folders:create',
  FOLDERS_RENAME: 'folders:rename',
  FOLDERS_DELETE: 'folders:delete',

  SETTINGS_GET_ALL: 'settings:get-all',
  SETTINGS_UPDATE: 'settings:update',

  VAULT_STATUS: 'vault:status',
  VAULT_SETUP: 'vault:setup',
  VAULT_UNLOCK: 'vault:unlock',
  VAULT_LOCK: 'vault:lock',
  VAULT_RESET: 'vault:reset',
  VAULT_CHANGE_PASSWORD: 'vault:change-password',

  // Renderer -> Main (ipcRenderer.send / ipcMain.on)
  WIDGET_POINTER_DOWN: 'widget:pointer-down',
  WIDGET_DRAG_MOVE: 'widget:drag-move',
  WIDGET_DRAG_END: 'widget:drag-end',
  WIDGET_TOGGLE_POPOVER: 'widget:toggle-popover',
  WIDGET_HIDE: 'widget:hide',
  POPOVER_CLOSE: 'popover:close',

  // Main -> Renderer (webContents.send / ipcRenderer.on)
  CLIPS_UPDATED: 'clips:updated',
  FOLDERS_UPDATED: 'folders:updated',
  SETTINGS_CHANGED: 'settings:changed',
  POPOVER_OPENED: 'popover:opened',
  VAULT_STATE_CHANGED: 'vault:state-changed',
  DISMISS_HOVER_CHANGED: 'dismiss:hover-changed'
} as const)

export type IpcChannel = (typeof IPC_CHANNELS)[keyof typeof IPC_CHANNELS]

export const INVOKE_CHANNEL_WHITELIST = Object.freeze(
  new Set<string>([
    IPC_CHANNELS.CLIPS_QUERY,
    IPC_CHANNELS.CLIPS_COPY,
    IPC_CHANNELS.CLIPS_TOGGLE_PIN,
    IPC_CHANNELS.CLIPS_RENAME,
    IPC_CHANNELS.CLIPS_SET_FOLDER,
    IPC_CHANNELS.CLIPS_DELETE,
    IPC_CHANNELS.CLIPS_CLEAR_ALL,
    IPC_CHANNELS.CLIPS_OPEN_LINK,
    IPC_CHANNELS.FOLDERS_LIST,
    IPC_CHANNELS.FOLDERS_CREATE,
    IPC_CHANNELS.FOLDERS_RENAME,
    IPC_CHANNELS.FOLDERS_DELETE,
    IPC_CHANNELS.SETTINGS_GET_ALL,
    IPC_CHANNELS.SETTINGS_UPDATE,
    IPC_CHANNELS.VAULT_STATUS,
    IPC_CHANNELS.VAULT_SETUP,
    IPC_CHANNELS.VAULT_UNLOCK,
    IPC_CHANNELS.VAULT_LOCK,
    IPC_CHANNELS.VAULT_RESET,
    IPC_CHANNELS.VAULT_CHANGE_PASSWORD
  ])
)

export const SEND_CHANNEL_WHITELIST = Object.freeze(
  new Set<string>([
    IPC_CHANNELS.WIDGET_POINTER_DOWN,
    IPC_CHANNELS.WIDGET_DRAG_MOVE,
    IPC_CHANNELS.WIDGET_DRAG_END,
    IPC_CHANNELS.WIDGET_TOGGLE_POPOVER,
    IPC_CHANNELS.WIDGET_HIDE,
    IPC_CHANNELS.POPOVER_CLOSE
  ])
)

export const PUSH_CHANNEL_WHITELIST = Object.freeze(
  new Set<string>([
    IPC_CHANNELS.CLIPS_UPDATED,
    IPC_CHANNELS.FOLDERS_UPDATED,
    IPC_CHANNELS.SETTINGS_CHANGED,
    IPC_CHANNELS.POPOVER_OPENED,
    IPC_CHANNELS.VAULT_STATE_CHANGED,
    IPC_CHANNELS.DISMISS_HOVER_CHANGED
  ])
)
