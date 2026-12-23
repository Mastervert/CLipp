import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import {
  INVOKE_CHANNEL_WHITELIST,
  IPC_CHANNELS,
  PUSH_CHANNEL_WHITELIST,
  SEND_CHANNEL_WHITELIST
} from '../shared/ipc-channels'
import type {
  AppSettings,
  Clip,
  ClippApi,
  ClipsQueryPayload,
  ClipsUpdatedEvent,
  Folder,
  ScreenPointPayload,
  SettingsUpdatePayload,
  VaultChangePasswordResult,
  VaultStatus,
  VaultUnlockResult
} from '../shared/types'
import {
  validateChangePassword,
  validateClearAllPayload,
  validateClipRename,
  validateClipSetFolder,
  validateClipsQuery,
  validateFolderCreate,
  validateFolderRename,
  validateMasterPassword,
  validatePopoverClose,
  validatePositiveIntId,
  validateScreenPoint,
  validateSettingsUpdate
} from '../shared/validators'

if (!process.contextIsolated) {
  throw new Error('Fatal security error: Preload must run with contextIsolation enabled.')
}

function safeInvoke<TResult>(channel: string, payload?: unknown): Promise<TResult> {
  if (!INVOKE_CHANNEL_WHITELIST.has(channel)) {
    return Promise.reject(new Error(`Blocked non-whitelisted invoke channel: ${channel}`))
  }
  return payload === undefined
    ? ipcRenderer.invoke(channel)
    : ipcRenderer.invoke(channel, payload)
}

function safeSend(channel: string, payload?: unknown): void {
  if (!SEND_CHANNEL_WHITELIST.has(channel)) {
    throw new Error(`Blocked non-whitelisted send channel: ${channel}`)
  }
  if (payload === undefined) {
    ipcRenderer.send(channel)
  } else {
    ipcRenderer.send(channel, payload)
  }
}

function safeSubscribe<TPayload>(
  channel: string,
  handler: (payload: TPayload) => void
): () => void {
  if (!PUSH_CHANNEL_WHITELIST.has(channel)) {
    throw new Error(`Blocked non-whitelisted subscription channel: ${channel}`)
  }
  if (typeof handler !== 'function') {
    throw new TypeError('Subscription callback must be a function.')
  }

  const wrappedListener = (_event: IpcRendererEvent, payload: TPayload): void => {
    handler(payload)
  }

  ipcRenderer.on(channel, wrappedListener)
  return () => {
    ipcRenderer.removeListener(channel, wrappedListener)
  }
}

const clippApi: ClippApi = Object.freeze({
  // Clips
  queryClips: (query: ClipsQueryPayload): Promise<Clip[]> => {
    const validated = validateClipsQuery(query)
    return safeInvoke<Clip[]>(IPC_CHANNELS.CLIPS_QUERY, validated)
  },

  copyClip: (id: number): Promise<boolean> => {
    const validated = validatePositiveIntId({ id })
    return safeInvoke<boolean>(IPC_CHANNELS.CLIPS_COPY, validated)
  },

  togglePinClip: (id: number): Promise<Clip | null> => {
    const validated = validatePositiveIntId({ id })
    return safeInvoke<Clip | null>(IPC_CHANNELS.CLIPS_TOGGLE_PIN, validated)
  },

  renameClip: (id: number, title: string | null): Promise<Clip | null> => {
    const validated = validateClipRename({ id, title })
    return safeInvoke<Clip | null>(IPC_CHANNELS.CLIPS_RENAME, validated)
  },

  setClipFolder: (id: number, folderId: number | null): Promise<Clip | null> => {
    const validated = validateClipSetFolder({ id, folderId })
    return safeInvoke<Clip | null>(IPC_CHANNELS.CLIPS_SET_FOLDER, validated)
  },

  deleteClip: (id: number): Promise<boolean> => {
    const validated = validatePositiveIntId({ id })
    return safeInvoke<boolean>(IPC_CHANNELS.CLIPS_DELETE, validated)
  },

  clearAllClips: (includePinned: boolean): Promise<number> => {
    const validated = validateClearAllPayload({ includePinned })
    return safeInvoke<number>(IPC_CHANNELS.CLIPS_CLEAR_ALL, validated)
  },

  openExternalLink: (id: number): Promise<boolean> => {
    const validated = validatePositiveIntId({ id })
    return safeInvoke<boolean>(IPC_CHANNELS.CLIPS_OPEN_LINK, validated)
  },

  // Folders
  listFolders: (): Promise<Folder[]> => {
    return safeInvoke<Folder[]>(IPC_CHANNELS.FOLDERS_LIST)
  },

  createFolder: (name: string): Promise<Folder | null> => {
    const validated = validateFolderCreate({ name })
    return safeInvoke<Folder | null>(IPC_CHANNELS.FOLDERS_CREATE, validated)
  },

  renameFolder: (id: number, name: string): Promise<Folder | null> => {
    const validated = validateFolderRename({ id, name })
    return safeInvoke<Folder | null>(IPC_CHANNELS.FOLDERS_RENAME, validated)
  },

  deleteFolder: (id: number): Promise<boolean> => {
    const validated = validatePositiveIntId({ id })
    return safeInvoke<boolean>(IPC_CHANNELS.FOLDERS_DELETE, validated)
  },

  // Settings
  getSettings: (): Promise<AppSettings> => {
    return safeInvoke<AppSettings>(IPC_CHANNELS.SETTINGS_GET_ALL)
  },

  updateSetting: (payload: SettingsUpdatePayload): Promise<AppSettings> => {
    const validated = validateSettingsUpdate(payload)
    return safeInvoke<AppSettings>(IPC_CHANNELS.SETTINGS_UPDATE, validated)
  },

  // Cryptographic Vault
  getVaultStatus: (): Promise<VaultStatus> => {
    return safeInvoke<VaultStatus>(IPC_CHANNELS.VAULT_STATUS)
  },

  setupVault: (password: string): Promise<VaultStatus> => {
    const validated = validateMasterPassword({ password })
    return safeInvoke<VaultStatus>(IPC_CHANNELS.VAULT_SETUP, validated)
  },

  unlockVault: (password: string): Promise<VaultUnlockResult> => {
    const validated = validateMasterPassword({ password })
    return safeInvoke<VaultUnlockResult>(IPC_CHANNELS.VAULT_UNLOCK, validated)
  },

  lockVault: (): Promise<VaultStatus> => {
    return safeInvoke<VaultStatus>(IPC_CHANNELS.VAULT_LOCK)
  },

  resetVault: (): Promise<VaultStatus> => {
    return safeInvoke<VaultStatus>(IPC_CHANNELS.VAULT_RESET)
  },

  changePassword: (
    currentPassword: string,
    newPassword: string
  ): Promise<VaultChangePasswordResult> => {
    const validated = validateChangePassword({ currentPassword, newPassword })
    return safeInvoke<VaultChangePasswordResult>(IPC_CHANNELS.VAULT_CHANGE_PASSWORD, validated)
  },

  // Widget & Popover Window Controls
  widgetPointerDown: (point: ScreenPointPayload): void => {
    const validated = validateScreenPoint(point)
    safeSend(IPC_CHANNELS.WIDGET_POINTER_DOWN, validated)
  },

  widgetDragMove: (point: ScreenPointPayload): void => {
    const validated = validateScreenPoint(point)
    safeSend(IPC_CHANNELS.WIDGET_DRAG_MOVE, validated)
  },

  widgetDragEnd: (point: ScreenPointPayload): void => {
    const validated = validateScreenPoint(point)
    safeSend(IPC_CHANNELS.WIDGET_DRAG_END, validated)
  },

  togglePopover: (): void => {
    safeSend(IPC_CHANNELS.WIDGET_TOGGLE_POPOVER)
  },

  hideWidget: (): void => {
    safeSend(IPC_CHANNELS.WIDGET_HIDE)
  },

  closePopover: (restoreFocus = true): void => {
    const validated = validatePopoverClose({ restoreFocus })
    safeSend(IPC_CHANNELS.POPOVER_CLOSE, validated)
  },

  // Event Subscriptions
  onClipsUpdated: (callback: (event: ClipsUpdatedEvent) => void): (() => void) => {
    return safeSubscribe<ClipsUpdatedEvent>(IPC_CHANNELS.CLIPS_UPDATED, callback)
  },

  onFoldersUpdated: (callback: () => void): (() => void) => {
    return safeSubscribe<undefined>(IPC_CHANNELS.FOLDERS_UPDATED, () => callback())
  },

  onSettingsChanged: (callback: (settings: AppSettings) => void): (() => void) => {
    return safeSubscribe<AppSettings>(IPC_CHANNELS.SETTINGS_CHANGED, callback)
  },

  onPopoverOpened: (callback: () => void): (() => void) => {
    return safeSubscribe<undefined>(IPC_CHANNELS.POPOVER_OPENED, () => callback())
  },

  onVaultStateChanged: (callback: (status: VaultStatus) => void): (() => void) => {
    return safeSubscribe<VaultStatus>(IPC_CHANNELS.VAULT_STATE_CHANGED, callback)
  },

  onDismissHoverChanged: (callback: (hovering: boolean) => void): (() => void) => {
    return safeSubscribe<boolean>(IPC_CHANNELS.DISMISS_HOVER_CHANGED, callback)
  }
})

contextBridge.exposeInMainWorld('clipp', clippApi)
