export const MAX_CLIP_LENGTH = 1_048_576
export const MAX_CLIP_TITLE_LENGTH = 120
export const MAX_FOLDER_NAME_LENGTH = 60
export const MAX_SEARCH_LENGTH = 200
export const MAX_URL_LENGTH = 2_048
export const DEFAULT_QUERY_LIMIT = 200
export const MAX_QUERY_LIMIT = 500
export const MIN_MASTER_PASSWORD_LENGTH = 6
export const MAX_MASTER_PASSWORD_LENGTH = 256
export const MIN_QUICK_SELECT_SLOT = 1
export const MAX_QUICK_SELECT_SLOT = 99

export const RETENTION_DAYS_OPTIONS = [1, 3, 7, 14, 30] as const
export type RetentionDays = (typeof RETENTION_DAYS_OPTIONS)[number]

export const THEME_OPTIONS = ['light', 'dark', 'system'] as const
export type AppTheme = (typeof THEME_OPTIONS)[number]

export const AUTO_LOCK_MINUTES_OPTIONS = [0, 15, 30, 60] as const
export type AutoLockMinutes = (typeof AUTO_LOCK_MINUTES_OPTIONS)[number]

export const QUICK_SELECT_STYLE_OPTIONS = ['off', 'direct', 'alt', 'ctrl'] as const
export type QuickSelectStyle = (typeof QUICK_SELECT_STYLE_OPTIONS)[number]

export type ClipType = 'text' | 'link'
export type ClipFilter = 'all' | 'pinned' | 'links' | 'text'
export type ClipSortBy = 'newest' | 'most_used'

export interface Clip {
  id: number
  content: string
  contentHash: string
  title: string | null
  folderId: number | null
  type: ClipType
  isPinned: boolean
  copyCount: number
  createdAt: number
  updatedAt: number
}

export interface Folder {
  id: number
  name: string
  createdAt: number
  updatedAt: number
}

export type WidgetEdge = 'left' | 'right'

export interface WidgetPosition {
  edge: WidgetEdge
  yRatio: number
  displayId: number | null
}

export interface AppSettings {
  retentionDays: RetentionDays
  pauseCapture: boolean
  hideOnFullscreen: boolean
  autoPasteOnSelect: boolean
  theme: AppTheme
  launchAtLogin: boolean
  autoLockMinutes: AutoLockMinutes
  lockOnSleep: boolean
  quickSelectStyle: QuickSelectStyle
  quickSelectMin: number
  quickSelectMax: number
  widgetPosition: WidgetPosition
}

export type EditableSettingKey =
  | 'retention_days'
  | 'pause_capture'
  | 'hide_on_fullscreen'
  | 'auto_paste_on_select'
  | 'theme'
  | 'launch_at_login'
  | 'auto_lock_minutes'
  | 'lock_on_sleep'
  | 'quick_select_style'
  | 'quick_select_min'
  | 'quick_select_max'

export type SettingKey = EditableSettingKey | 'widget_position' | 'vault_salt' | 'vault_verifier'

export type SettingsUpdatePayload =
  | { key: 'retention_days'; value: RetentionDays }
  | { key: 'pause_capture'; value: boolean }
  | { key: 'hide_on_fullscreen'; value: boolean }
  | { key: 'auto_paste_on_select'; value: boolean }
  | { key: 'theme'; value: AppTheme }
  | { key: 'launch_at_login'; value: boolean }
  | { key: 'auto_lock_minutes'; value: AutoLockMinutes }
  | { key: 'lock_on_sleep'; value: boolean }
  | { key: 'quick_select_style'; value: QuickSelectStyle }
  | { key: 'quick_select_min'; value: number }
  | { key: 'quick_select_max'; value: number }

export interface VaultStatus {
  isInitialized: boolean
  isUnlocked: boolean
  failedAttempts: number
  retryAfterMs: number
}

export interface VaultPasswordPayload {
  password: string
}

export interface VaultChangePasswordPayload {
  currentPassword: string
  newPassword: string
}

export interface VaultUnlockResult {
  unlocked: boolean
  status: VaultStatus
  error?: string
}

export interface VaultChangePasswordResult {
  changed: boolean
  status: VaultStatus
  error?: string
}

export interface ClipsQueryPayload {
  search?: string
  filter: ClipFilter
  sortBy: ClipSortBy
  folderId?: number | null
  limit?: number
}

export interface NormalizedClipsQuery {
  search: string
  filter: ClipFilter
  sortBy: ClipSortBy
  folderId: number | null
  limit: number
}

export interface ClipIdPayload {
  id: number
}

export interface ClipRenamePayload {
  id: number
  title: string | null
}

export interface ClipSetFolderPayload {
  id: number
  folderId: number | null
}

export interface FolderCreatePayload {
  name: string
}

export interface FolderRenamePayload {
  id: number
  name: string
}

export interface ClearAllPayload {
  includePinned: boolean
}

export interface ScreenPointPayload {
  screenX: number
  screenY: number
}

export interface PopoverClosePayload {
  restoreFocus: boolean
}

export type ClipsUpdateReason = 'captured' | 'updated' | 'deleted' | 'cleared' | 'cleaned'

export interface ClipsUpdatedEvent {
  reason: ClipsUpdateReason
}

export interface ClippApi {
  // Clips
  queryClips: (query: ClipsQueryPayload) => Promise<Clip[]>
  copyClip: (id: number) => Promise<boolean>
  togglePinClip: (id: number) => Promise<Clip | null>
  renameClip: (id: number, title: string | null) => Promise<Clip | null>
  setClipFolder: (id: number, folderId: number | null) => Promise<Clip | null>
  deleteClip: (id: number) => Promise<boolean>
  clearAllClips: (includePinned: boolean) => Promise<number>
  openExternalLink: (id: number) => Promise<boolean>

  // Folders
  listFolders: () => Promise<Folder[]>
  createFolder: (name: string) => Promise<Folder | null>
  renameFolder: (id: number, name: string) => Promise<Folder | null>
  deleteFolder: (id: number) => Promise<boolean>

  // Settings
  getSettings: () => Promise<AppSettings>
  updateSetting: (payload: SettingsUpdatePayload) => Promise<AppSettings>

  // Cryptographic Vault
  getVaultStatus: () => Promise<VaultStatus>
  setupVault: (password: string) => Promise<VaultStatus>
  unlockVault: (password: string) => Promise<VaultUnlockResult>
  lockVault: () => Promise<VaultStatus>
  resetVault: () => Promise<VaultStatus>
  changePassword: (
    currentPassword: string,
    newPassword: string
  ) => Promise<VaultChangePasswordResult>

  // Widget & Popover Window Controls
  widgetPointerDown: (point: ScreenPointPayload) => void
  widgetDragMove: (point: ScreenPointPayload) => void
  widgetDragEnd: (point: ScreenPointPayload) => void
  togglePopover: () => void
  hideWidget: () => void
  closePopover: (restoreFocus?: boolean) => void

  // Event Subscriptions (each returns an unsubscribe disposer)
  onClipsUpdated: (callback: (event: ClipsUpdatedEvent) => void) => () => void
  onFoldersUpdated: (callback: () => void) => () => void
  onSettingsChanged: (callback: (settings: AppSettings) => void) => () => void
  onPopoverOpened: (callback: () => void) => () => void
  onVaultStateChanged: (callback: (status: VaultStatus) => void) => () => void
  onDismissHoverChanged: (callback: (hovering: boolean) => void) => () => void
}

declare global {
  interface Window {
    clipp: ClippApi
  }
}
