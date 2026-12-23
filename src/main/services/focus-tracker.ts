import koffi from 'koffi'

const INPUT_KEYBOARD = 1
const KEYEVENTF_KEYUP = 0x0002
const MONITOR_DEFAULTTONULL = 0

const VK_SHIFT = 0x10
const VK_CONTROL = 0x11
const VK_MENU = 0x12 // Alt
const VK_V = 0x56
const VK_LWIN = 0x5b
const VK_RWIN = 0x5c
const VK_LSHIFT = 0xa0
const VK_RSHIFT = 0xa1
const VK_LMENU = 0xa4
const VK_RMENU = 0xa5

const EXCLUDED_SHELL_CLASSES = new Set<string>([
  'Progman',
  'WorkerW',
  'Shell_TrayWnd',
  'Shell_SecondaryTrayWnd'
])

const PASTE_FOCUS_SETTLE_MS = 55
const MODIFIER_WAIT_TIMEOUT_MS = 250
const MODIFIER_POLL_STEP_MS = 25

interface Win32Rect {
  left: number
  top: number
  right: number
  bottom: number
}

interface Win32MonitorInfo {
  cbSize: number
  rcMonitor: Win32Rect
  rcWork: Win32Rect
  dwFlags: number
}

interface KeybdInputPayload {
  type: number
  u: {
    ki: {
      wVk: number
      wScan: number
      dwFlags: number
      time: number
      dwExtraInfo: number
    }
  }
}

interface Win32Bindings {
  GetForegroundWindow: () => number
  SetForegroundWindow: (hWnd: number) => number
  IsWindow: (hWnd: number) => number
  IsWindowVisible: (hWnd: number) => number
  IsIconic: (hWnd: number) => number
  GetWindowThreadProcessId: (hWnd: number, pidOut: [number]) => number
  GetClassNameW: (hWnd: number, buf: Uint16Array, maxCount: number) => number
  GetWindowRect: (hWnd: number, rectOut: Win32Rect) => number
  MonitorFromWindow: (hWnd: number, dwFlags: number) => number
  GetMonitorInfoW: (hMonitor: number, infoInOut: Win32MonitorInfo) => number
  GetAsyncKeyState: (vKey: number) => number
  SendInput: (cInputs: number, pInputs: KeybdInputPayload[], cbSize: number) => number
  inputStructSize: number
  monitorInfoStructSize: number
}

function loadWin32Bindings(): Win32Bindings | null {
  if (process.platform !== 'win32') {
    return null
  }

  try {
    const user32 = koffi.load('user32.dll')

    const RECT = koffi.struct('CLIPP_WIN32_RECT', {
      left: 'int32_t',
      top: 'int32_t',
      right: 'int32_t',
      bottom: 'int32_t'
    })

    const MONITORINFO = koffi.struct('CLIPP_WIN32_MONITORINFO', {
      cbSize: 'uint32_t',
      rcMonitor: RECT,
      rcWork: RECT,
      dwFlags: 'uint32_t'
    })

    const MOUSEINPUT = koffi.struct('CLIPP_WIN32_MOUSEINPUT', {
      dx: 'int32_t',
      dy: 'int32_t',
      mouseData: 'uint32_t',
      dwFlags: 'uint32_t',
      time: 'uint32_t',
      dwExtraInfo: 'uintptr_t'
    })

    const KEYBDINPUT = koffi.struct('CLIPP_WIN32_KEYBDINPUT', {
      wVk: 'uint16_t',
      wScan: 'uint16_t',
      dwFlags: 'uint32_t',
      time: 'uint32_t',
      dwExtraInfo: 'uintptr_t'
    })

    const HARDWAREINPUT = koffi.struct('CLIPP_WIN32_HARDWAREINPUT', {
      uMsg: 'uint32_t',
      wParamL: 'uint16_t',
      wParamH: 'uint16_t'
    })

    const INPUT_UNION = koffi.union('CLIPP_WIN32_INPUT_UNION', {
      mi: MOUSEINPUT,
      ki: KEYBDINPUT,
      hi: HARDWAREINPUT
    })

    const INPUT = koffi.struct('CLIPP_WIN32_INPUT', {
      type: 'uint32_t',
      u: INPUT_UNION
    })

    return {
      GetForegroundWindow: user32.func('intptr_t __stdcall GetForegroundWindow()'),
      SetForegroundWindow: user32.func('int __stdcall SetForegroundWindow(intptr_t hWnd)'),
      IsWindow: user32.func('int __stdcall IsWindow(intptr_t hWnd)'),
      IsWindowVisible: user32.func('int __stdcall IsWindowVisible(intptr_t hWnd)'),
      IsIconic: user32.func('int __stdcall IsIconic(intptr_t hWnd)'),
      GetWindowThreadProcessId: user32.func(
        'uint32_t __stdcall GetWindowThreadProcessId(intptr_t hWnd, _Out_ uint32_t *lpdwProcessId)'
      ),
      GetClassNameW: user32.func(
        'int __stdcall GetClassNameW(intptr_t hWnd, _Out_ uint16_t *lpClassName, int nMaxCount)'
      ),
      GetWindowRect: user32.func(
        'int __stdcall GetWindowRect(intptr_t hWnd, _Out_ CLIPP_WIN32_RECT *lpRect)'
      ),
      MonitorFromWindow: user32.func(
        'intptr_t __stdcall MonitorFromWindow(intptr_t hWnd, uint32_t dwFlags)'
      ),
      GetMonitorInfoW: user32.func(
        'int __stdcall GetMonitorInfoW(intptr_t hMonitor, _Inout_ CLIPP_WIN32_MONITORINFO *lpmi)'
      ),
      GetAsyncKeyState: user32.func('int16_t __stdcall GetAsyncKeyState(int vKey)'),
      SendInput: user32.func(
        'uint32_t __stdcall SendInput(uint32_t cInputs, const CLIPP_WIN32_INPUT *pInputs, int cbSize)'
      ),
      inputStructSize: koffi.sizeof(INPUT),
      monitorInfoStructSize: koffi.sizeof(MONITORINFO)
    }
  } catch (err) {
    console.error('[FocusTracker] Failed to initialize Win32 user32.dll bindings:', err)
    return null
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function makeKeyEvent(vk: number, keyUp: boolean): KeybdInputPayload {
  return {
    type: INPUT_KEYBOARD,
    u: {
      ki: {
        wVk: vk,
        wScan: 0,
        dwFlags: keyUp ? KEYEVENTF_KEYUP : 0,
        time: 0,
        dwExtraInfo: 0
      }
    }
  }
}

export class FocusTracker {
  private readonly win32: Win32Bindings | null
  private readonly ownPid: number
  private savedHwnd = 0

  constructor() {
    this.win32 = loadWin32Bindings()
    this.ownPid = process.pid
  }

  private getWindowPid(hwnd: number): number {
    if (!this.win32 || hwnd === 0) {
      return 0
    }
    try {
      const pidOut: [number] = [0]
      this.win32.GetWindowThreadProcessId(hwnd, pidOut)
      return pidOut[0]
    } catch {
      return 0
    }
  }

  private getWindowClassName(hwnd: number): string {
    if (!this.win32 || hwnd === 0) {
      return ''
    }
    try {
      const buf = new Uint16Array(256)
      const len = this.win32.GetClassNameW(hwnd, buf, buf.length)
      if (len <= 0) {
        return ''
      }
      return Buffer.from(buf.buffer, 0, len * 2).toString('utf16le')
    } catch {
      return ''
    }
  }

  /**
   * Snapshots the user's currently active external foreground window before CLipp
   * opens or focuses `popoverWindow`.
   */
  captureForegroundWindow(): void {
    if (!this.win32) {
      return
    }

    try {
      const hwnd = this.win32.GetForegroundWindow()
      if (!hwnd || !this.win32.IsWindow(hwnd)) {
        return
      }

      // Never overwrite saved target with CLipp's own windows or taskbar chrome
      if (this.getWindowPid(hwnd) === this.ownPid) {
        return
      }

      const className = this.getWindowClassName(hwnd)
      if (className === 'Shell_TrayWnd' || className === 'Shell_SecondaryTrayWnd') {
        return
      }

      this.savedHwnd = hwnd
    } catch (err) {
      console.error('[FocusTracker] captureForegroundWindow failed:', err)
    }
  }

  private areConflictingModifiersPressed(): boolean {
    if (!this.win32) {
      return false
    }
    try {
      const keysToCheck = [
        VK_SHIFT,
        VK_LSHIFT,
        VK_RSHIFT,
        VK_MENU,
        VK_LMENU,
        VK_RMENU,
        VK_LWIN,
        VK_RWIN
      ]
      for (const vk of keysToCheck) {
        if ((this.win32.GetAsyncKeyState(vk) & 0x8000) !== 0) {
          return true
        }
      }
      return false
    } catch {
      return false
    }
  }

  private async waitForConflictingModifiersRelease(): Promise<boolean> {
    const deadline = Date.now() + MODIFIER_WAIT_TIMEOUT_MS
    while (Date.now() < deadline) {
      if (!this.areConflictingModifiersPressed()) {
        return true
      }
      await sleep(MODIFIER_POLL_STEP_MS)
    }
    return !this.areConflictingModifiersPressed()
  }

  /**
   * Patch #5 (Windows Focus Handoff & Safe Auto-Paste):
   * 1. Verifies `IsWindow(savedHwnd)` and calls `SetForegroundWindow(savedHwnd)` BEFORE
   *    hiding `popoverWindow` (`onAfterForegroundHandoff`) so Windows allows foreground transfer
   *    while CLipp still holds foreground rights.
   * 2. When `sendPaste` is true, waits for Shift/Alt/Win modifiers to clear and sends a
   *    balanced Ctrl+V `SendInput` sequence with failsafe `VK_CONTROL` release.
   */
  async restoreFocus(
    sendPaste: boolean,
    onAfterForegroundHandoff?: () => void
  ): Promise<boolean> {
    const targetHwnd = this.savedHwnd
    if (!this.win32 || !targetHwnd) {
      onAfterForegroundHandoff?.()
      return false
    }

    let handoffSucceeded = false
    try {
      if (this.win32.IsWindow(targetHwnd)) {
        handoffSucceeded = this.win32.SetForegroundWindow(targetHwnd) !== 0
      }
    } catch (err) {
      console.error('[FocusTracker] SetForegroundWindow failed:', err)
    } finally {
      // Hide CLipp's popover right after foreground rights have been handed back
      onAfterForegroundHandoff?.()
    }

    if (!sendPaste || !handoffSucceeded || !this.win32) {
      return handoffSucceeded
    }

    try {
      await sleep(PASTE_FOCUS_SETTLE_MS)

      // Confirm target window actually owns focus before injecting keystrokes
      if (this.win32.GetForegroundWindow() !== targetHwnd) {
        return false
      }

      // Guard against stuck Shift/Alt/Win keys (e.g., right after Ctrl+Shift+V shortcut)
      const modifiersClear = await this.waitForConflictingModifiersRelease()
      if (!modifiersClear) {
        console.warn('[FocusTracker] Skipped auto-paste because modifier keys remained pressed.')
        return false
      }

      const sequence: KeybdInputPayload[] = [
        makeKeyEvent(VK_CONTROL, false),
        makeKeyEvent(VK_V, false),
        makeKeyEvent(VK_V, true),
        makeKeyEvent(VK_CONTROL, true)
      ]

      const sent = this.win32.SendInput(sequence.length, sequence, this.win32.inputStructSize)
      if (sent < sequence.length) {
        // Failsafe: ensure VK_CONTROL is never left depressed
        const releaseCtrl = [makeKeyEvent(VK_CONTROL, true)]
        this.win32.SendInput(1, releaseCtrl, this.win32.inputStructSize)
      }
      return sent === sequence.length
    } catch (err) {
      console.error('[FocusTracker] SendInput Ctrl+V failed:', err)
      try {
        const releaseCtrl = [makeKeyEvent(VK_CONTROL, true)]
        this.win32.SendInput(1, releaseCtrl, this.win32.inputStructSize)
      } catch {
        // Ignore secondary failsafe error
      }
      return false
    }
  }

  /**
   * Detects whether an external foreground application is running fullscreen on its monitor.
   * Excludes `Progman`, `WorkerW`, `Shell_TrayWnd`, `Shell_SecondaryTrayWnd`, and CLipp's own windows.
   */
  isForegroundFullscreen(): boolean {
    if (!this.win32) {
      return false
    }

    try {
      const hwnd = this.win32.GetForegroundWindow()
      if (!hwnd || !this.win32.IsWindow(hwnd)) {
        return false
      }

      if (!this.win32.IsWindowVisible(hwnd) || this.win32.IsIconic(hwnd)) {
        return false
      }

      if (this.getWindowPid(hwnd) === this.ownPid) {
        return false
      }

      const className = this.getWindowClassName(hwnd)
      if (!className || EXCLUDED_SHELL_CLASSES.has(className)) {
        return false
      }

      const winRect: Win32Rect = { left: 0, top: 0, right: 0, bottom: 0 }
      if (!this.win32.GetWindowRect(hwnd, winRect)) {
        return false
      }

      const monitor = this.win32.MonitorFromWindow(hwnd, MONITOR_DEFAULTTONULL)
      if (!monitor) {
        return false
      }

      const monInfo: Win32MonitorInfo = {
        cbSize: this.win32.monitorInfoStructSize,
        rcMonitor: { left: 0, top: 0, right: 0, bottom: 0 },
        rcWork: { left: 0, top: 0, right: 0, bottom: 0 },
        dwFlags: 0
      }

      if (!this.win32.GetMonitorInfoW(monitor, monInfo)) {
        return false
      }

      const { rcMonitor } = monInfo
      const monWidth = rcMonitor.right - rcMonitor.left
      const monHeight = rcMonitor.bottom - rcMonitor.top
      if (monWidth <= 0 || monHeight <= 0) {
        return false
      }

      return (
        winRect.left <= rcMonitor.left &&
        winRect.top <= rcMonitor.top &&
        winRect.right >= rcMonitor.right &&
        winRect.bottom >= rcMonitor.bottom
      )
    } catch (err) {
      console.error('[FocusTracker] isForegroundFullscreen check failed:', err)
      return false
    }
  }
}
