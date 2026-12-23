import { globalShortcut } from 'electron'

export const POPOVER_GLOBAL_SHORTCUT = 'CommandOrControl+Shift+V'

export class ShortcutManager {
  private registered = false

  register(onTrigger: () => void): boolean {
    if (this.registered) {
      return true
    }

    try {
      const ok = globalShortcut.register(POPOVER_GLOBAL_SHORTCUT, () => {
        onTrigger()
      })
      this.registered = ok
      if (!ok) {
        console.warn(
          `[ShortcutManager] Global shortcut "${POPOVER_GLOBAL_SHORTCUT}" is already in use by another application.`
        )
      }
      return ok
    } catch (err) {
      console.error('[ShortcutManager] Failed to register global shortcut:', err)
      return false
    }
  }

  unregisterAll(): void {
    try {
      if (this.registered) {
        globalShortcut.unregister(POPOVER_GLOBAL_SHORTCUT)
        this.registered = false
      }
      globalShortcut.unregisterAll()
    } catch (err) {
      console.error('[ShortcutManager] Failed to unregister global shortcuts:', err)
    }
  }
}
