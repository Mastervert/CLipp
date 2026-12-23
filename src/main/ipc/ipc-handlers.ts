import {
  ipcMain,
  shell,
  type IpcMainEvent,
  type IpcMainInvokeEvent
} from 'electron'
import { IPC_CHANNELS } from '../../shared/ipc-channels'
import type {
  AppSettings,
  ClipsUpdatedEvent,
  ScreenPointPayload,
  VaultStatus
} from '../../shared/types'
import {
  assertSafeHttpUrl,
  ValidationError,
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
} from '../../shared/validators'
import type { ClipsRepository } from '../db/clips.repo'
import type { FoldersRepository } from '../db/folders.repo'
import type { SettingsRepository } from '../db/settings.repo'
import {
  CryptoVault,
  VaultLockedError,
  VaultOperationError,
  VaultTamperError
} from '../security/crypto-vault'
import type { CleanupEngine } from '../services/cleanup-engine'
import type { ClipboardWatcher } from '../services/clipboard-watcher'
import type { FocusTracker } from '../services/focus-tracker'

export interface WindowControlHooks {
  onWidgetPointerDown?: (point: ScreenPointPayload) => void
  onWidgetDragMove?: (point: ScreenPointPayload) => void
  onWidgetDragEnd?: (point: ScreenPointPayload) => void
  onTogglePopover?: () => void
  onHideWidget?: () => void
  onHidePopover?: () => void
}

export interface IpcHandlerDependencies {
  assertTrustedSender: (event: IpcMainInvokeEvent | IpcMainEvent) => void
  clipsRepo: ClipsRepository
  foldersRepo: FoldersRepository
  settingsRepo: SettingsRepository
  vault: CryptoVault
  clipboardWatcher: ClipboardWatcher
  cleanupEngine: CleanupEngine
  focusTracker: FocusTracker
  broadcastClipsUpdated: (payload: ClipsUpdatedEvent) => void
  broadcastFoldersUpdated: () => void
  broadcastSettingsChanged: (settings: AppSettings) => void
  broadcastVaultStateChanged: (status: VaultStatus) => void
  onTrayStateChanged: () => void
  onLaunchAtLoginChanged: (openAtLogin: boolean) => void
  getWindowHooks: () => WindowControlHooks
}

function sanitizeErrorForRenderer(err: unknown): Error {
  if (
    err instanceof ValidationError ||
    err instanceof VaultLockedError ||
    err instanceof VaultOperationError ||
    err instanceof VaultTamperError
  ) {
    return new Error(err.message)
  }

  console.error('[IPC] Internal handler error:', err)
  return new Error('An unexpected error occurred while processing the request.')
}

export function registerIpcHandlers(deps: IpcHandlerDependencies): void {
  const {
    assertTrustedSender,
    clipsRepo,
    foldersRepo,
    settingsRepo,
    vault,
    clipboardWatcher,
    cleanupEngine,
    focusTracker,
    broadcastClipsUpdated,
    broadcastFoldersUpdated,
    broadcastSettingsChanged,
    broadcastVaultStateChanged,
    onTrayStateChanged,
    onLaunchAtLoginChanged,
    getWindowHooks
  } = deps

  function assertVaultUnlocked(): void {
    if (!vault.isUnlocked()) {
      throw new VaultLockedError()
    }
  }

  function registerSecureInvoke<TResult>(
    channel: string,
    handler: (event: IpcMainInvokeEvent, rawPayload: unknown) => Promise<TResult> | TResult
  ): void {
    ipcMain.removeHandler(channel)
    ipcMain.handle(channel, async (event, rawPayload: unknown) => {
      try {
        assertTrustedSender(event)
        return await handler(event, rawPayload)
      } catch (err) {
        throw sanitizeErrorForRenderer(err)
      }
    })
  }

  function registerSecureSend(
    channel: string,
    handler: (event: IpcMainEvent, rawPayload: unknown) => void
  ): void {
    ipcMain.removeAllListeners(channel)
    ipcMain.on(channel, (event, rawPayload: unknown) => {
      try {
        assertTrustedSender(event)
        handler(event, rawPayload)
      } catch (err) {
        console.error(`[IPC] Rejected or failed send on "${channel}":`, err)
      }
    })
  }

  // ============================================================================
  // Vault Channels
  // ============================================================================
  registerSecureInvoke(IPC_CHANNELS.VAULT_STATUS, () => {
    return vault.getStatus()
  })

  registerSecureInvoke(IPC_CHANNELS.VAULT_SETUP, async (_event, rawPayload) => {
    const { password } = validateMasterPassword(rawPayload)
    const status = await vault.setup(password)
    await clipboardWatcher.refreshBaseline()
    onTrayStateChanged()
    broadcastVaultStateChanged(status)
    return status
  })

  registerSecureInvoke(IPC_CHANNELS.VAULT_UNLOCK, async (_event, rawPayload) => {
    const { password } = validateMasterPassword(rawPayload)
    const result = await vault.unlock(password)
    if (result.unlocked) {
      await clipboardWatcher.refreshBaseline()
      onTrayStateChanged()
      broadcastVaultStateChanged(result.status)
      broadcastClipsUpdated({ reason: 'updated' })
      broadcastFoldersUpdated()
    }
    return result
  })

  registerSecureInvoke(IPC_CHANNELS.VAULT_LOCK, () => {
    const status = vault.lock()
    onTrayStateChanged()
    broadcastVaultStateChanged(status)
    return status
  })

  registerSecureInvoke(IPC_CHANNELS.VAULT_RESET, async () => {
    const status = vault.resetVault()
    await clipboardWatcher.refreshBaseline()
    onTrayStateChanged()
    broadcastVaultStateChanged(status)
    broadcastClipsUpdated({ reason: 'cleared' })
    broadcastFoldersUpdated()
    return status
  })

  registerSecureInvoke(IPC_CHANNELS.VAULT_CHANGE_PASSWORD, async (_event, rawPayload) => {
    assertVaultUnlocked()
    const { currentPassword, newPassword } = validateChangePassword(rawPayload)
    const result = await vault.changePassword(currentPassword, newPassword)
    if (result.changed) {
      onTrayStateChanged()
      broadcastVaultStateChanged(result.status)
    }
    return result
  })

  // ============================================================================
  // Clips Channels (Strictly blocked while vault is locked)
  // ============================================================================
  registerSecureInvoke(IPC_CHANNELS.CLIPS_QUERY, (_event, rawPayload) => {
    assertVaultUnlocked()
    const query = validateClipsQuery(rawPayload)
    return clipsRepo.queryClips(query)
  })

  registerSecureInvoke(IPC_CHANNELS.CLIPS_COPY, async (_event, rawPayload) => {
    assertVaultUnlocked()
    const { id } = validatePositiveIntId(rawPayload)
    const clip = clipsRepo.getClipById(id)
    if (!clip) {
      return false
    }

    await clipboardWatcher.writeFromClipp(clip.content)
    clipsRepo.incrementCopyCount(id)
    broadcastClipsUpdated({ reason: 'updated' })

    const { autoPasteOnSelect } = settingsRepo.getAllSettings()
    const hooks = getWindowHooks()
    await focusTracker.restoreFocus(autoPasteOnSelect, () => {
      hooks.onHidePopover?.()
    })

    return true
  })

  registerSecureInvoke(IPC_CHANNELS.CLIPS_TOGGLE_PIN, (_event, rawPayload) => {
    assertVaultUnlocked()
    const { id } = validatePositiveIntId(rawPayload)
    const updated = clipsRepo.togglePin(id)
    if (updated) {
      broadcastClipsUpdated({ reason: 'updated' })
    }
    return updated
  })

  registerSecureInvoke(IPC_CHANNELS.CLIPS_RENAME, (_event, rawPayload) => {
    assertVaultUnlocked()
    const { id, title } = validateClipRename(rawPayload)
    const updated = clipsRepo.renameClip(id, title)
    if (updated) {
      broadcastClipsUpdated({ reason: 'updated' })
    }
    return updated
  })

  registerSecureInvoke(IPC_CHANNELS.CLIPS_SET_FOLDER, (_event, rawPayload) => {
    assertVaultUnlocked()
    const { id, folderId } = validateClipSetFolder(rawPayload)
    const updated = clipsRepo.assignClipFolder(id, folderId)
    if (updated) {
      broadcastClipsUpdated({ reason: 'updated' })
    }
    return updated
  })

  registerSecureInvoke(IPC_CHANNELS.CLIPS_DELETE, (_event, rawPayload) => {
    assertVaultUnlocked()
    const { id } = validatePositiveIntId(rawPayload)
    const deleted = clipsRepo.deleteClip(id)
    if (deleted) {
      broadcastClipsUpdated({ reason: 'deleted' })
    }
    return deleted
  })

  registerSecureInvoke(IPC_CHANNELS.CLIPS_CLEAR_ALL, (_event, rawPayload) => {
    assertVaultUnlocked()
    const { includePinned } = validateClearAllPayload(rawPayload)
    const removedCount = clipsRepo.clearClips(includePinned)
    if (removedCount > 0) {
      broadcastClipsUpdated({ reason: 'cleared' })
    }
    return removedCount
  })

  registerSecureInvoke(IPC_CHANNELS.CLIPS_OPEN_LINK, async (_event, rawPayload) => {
    assertVaultUnlocked()
    const { id } = validatePositiveIntId(rawPayload)
    const clip = clipsRepo.getClipById(id)
    if (!clip) {
      return false
    }

    // Strict protocol validation: only http:// and https:// URLs are permitted
    const safeUrl = assertSafeHttpUrl(clip.content)
    getWindowHooks().onHidePopover?.()
    await shell.openExternal(safeUrl)
    return true
  })

  // ============================================================================
  // Folders Channels (Strictly blocked while vault is locked)
  // ============================================================================
  registerSecureInvoke(IPC_CHANNELS.FOLDERS_LIST, () => {
    assertVaultUnlocked()
    return foldersRepo.listFolders()
  })

  registerSecureInvoke(IPC_CHANNELS.FOLDERS_CREATE, (_event, rawPayload) => {
    assertVaultUnlocked()
    const { name } = validateFolderCreate(rawPayload)
    const created = foldersRepo.createFolder(name)
    if (created) {
      broadcastFoldersUpdated()
    }
    return created
  })

  registerSecureInvoke(IPC_CHANNELS.FOLDERS_RENAME, (_event, rawPayload) => {
    assertVaultUnlocked()
    const { id, name } = validateFolderRename(rawPayload)
    const renamed = foldersRepo.renameFolder(id, name)
    if (renamed) {
      broadcastFoldersUpdated()
    }
    return renamed
  })

  registerSecureInvoke(IPC_CHANNELS.FOLDERS_DELETE, (_event, rawPayload) => {
    assertVaultUnlocked()
    const { id } = validatePositiveIntId(rawPayload)
    const deleted = foldersRepo.deleteFolder(id)
    if (deleted) {
      broadcastFoldersUpdated()
      broadcastClipsUpdated({ reason: 'updated' })
    }
    return deleted
  })

  // ============================================================================
  // Settings Channels
  // ============================================================================
  registerSecureInvoke(IPC_CHANNELS.SETTINGS_GET_ALL, () => {
    return settingsRepo.getAllSettings()
  })

  registerSecureInvoke(IPC_CHANNELS.SETTINGS_UPDATE, (_event, rawPayload) => {
    assertVaultUnlocked()
    const validated = validateSettingsUpdate(rawPayload)
    const updatedSettings = settingsRepo.updateSetting(validated)

    if (validated.key === 'pause_capture') {
      clipboardWatcher.setPaused(validated.value)
    } else if (validated.key === 'retention_days') {
      cleanupEngine.runNow()
    } else if (validated.key === 'launch_at_login') {
      onLaunchAtLoginChanged(validated.value)
    }

    onTrayStateChanged()
    broadcastSettingsChanged(updatedSettings)
    return updatedSettings
  })

  // ============================================================================
  // Widget & Popover Window Control Channels
  // ============================================================================
  registerSecureSend(IPC_CHANNELS.WIDGET_POINTER_DOWN, (_event, rawPayload) => {
    const point = validateScreenPoint(rawPayload)
    getWindowHooks().onWidgetPointerDown?.(point)
  })

  registerSecureSend(IPC_CHANNELS.WIDGET_DRAG_MOVE, (_event, rawPayload) => {
    const point = validateScreenPoint(rawPayload)
    getWindowHooks().onWidgetDragMove?.(point)
  })

  registerSecureSend(IPC_CHANNELS.WIDGET_DRAG_END, (_event, rawPayload) => {
    const point = validateScreenPoint(rawPayload)
    getWindowHooks().onWidgetDragEnd?.(point)
  })

  registerSecureSend(IPC_CHANNELS.WIDGET_TOGGLE_POPOVER, () => {
    getWindowHooks().onTogglePopover?.()
  })

  registerSecureSend(IPC_CHANNELS.WIDGET_HIDE, () => {
    getWindowHooks().onHideWidget?.()
  })

  registerSecureSend(IPC_CHANNELS.POPOVER_CLOSE, (_event, rawPayload) => {
    const { restoreFocus } = validatePopoverClose(rawPayload)
    const hooks = getWindowHooks()
    if (restoreFocus) {
      void focusTracker.restoreFocus(false, () => {
        hooks.onHidePopover?.()
      })
    } else {
      hooks.onHidePopover?.()
    }
  })
}
