# CLipp

**A sleek, local-first, AES-256-GCM encrypted Windows desktop clipboard manager for Text & Links.**

> Copyright (C) 2026 Raphael  
> Licensed under the **GNU General Public License v3.0 (`GPL-3.0-only`)**. See [LICENSE](./LICENSE) for full terms.

<!-- Replace these placeholders with screenshots / GIFs before publishing -->
> _[Screenshot Placeholder: CLipp Popover Panel in Light & Dark Mode]_  
> _[GIF Placeholder: Bouncing CP Floating Bubble, Edge Snapping & Drag-Down-to-Hide]_

---

## Features

- **Bouncing "C P" Floating Message-Bubble Widget:** Always-on-top, non-focus-stealing floating icon that gently bounces on new copies, snaps smoothly to the left or right screen edge, hides automatically in fullscreen apps, and supports **drag-down-to-hide** or **right-click to hide** (toggleable anytime from the System Tray).
- **Local Encryption at Rest:** Clips, custom headings, and folder names are encrypted locally in SQLite using **AES-256-GCM** with keys derived from your master password via **`scrypt`** (`N=16384, r=8, p=1`). Deduplication uses keyed **HMAC-SHA256** so duplicate copies bump to the top without storing plaintext hashes.
- **Password Manager Protection:** Automatically detects and skips Windows confidential clipboard markers (`ExcludeClipboardContentFromMonitorProcessing`, `CanIncludeInClipboardHistory`, and `Clipboard Viewer Ignore`).
- **Light, Dark & System Themes:** Material You–inspired light-blue Light mode, sleek slate/blue Dark mode, and automatic OS theme sync, plus a one-click Sun/Moon toggle.
- **Encrypted Folders & Custom Clip Headings:** Organize clips into custom encrypted folders (`ON DELETE SET NULL` keeps clips safe if a folder is deleted) and add searchable custom headings to any clip.
- **Full-Clip Expand Modal:** Inspect long snippets in a clean, scrollable plain-text viewer with one-click Copy.
- **Customizable Quick-Number Paste:** Assign quick-select badges (`1–99`) triggered via **Direct** digits, **Alt + #**, **Ctrl + #**, or turned **Off**.
- **Auto-Delete Retention & Pinning:** Choose **1, 3, 7, 14, or 30 days** retention. Pinned clips are **never** auto-deleted.
- **Auto-Lock Security:** Automatically lock the vault (clearing encryption keys from RAM) when Windows sleeps/locks or after an idle timeout (**Never / 15m / 30m / 1h**), plus atomic **Change Master Password** re-encryption.
- **Fast Access Anywhere:** Global **`Ctrl+Shift+V`** shortcut, optional **Auto-Paste (`Ctrl+V`)** returning focus cleanly to your previous app, System Tray menu, and optional **Start with Windows** toggle.

---

## Download & Installation (Windows Only)

CLipp is built for **Windows 10 / 11 (x64)**.  
Approximate size: **~70–90 MB** installer (`.exe`), **~150–250 MB** installed on disk (includes the Electron runtime).

1. Download the latest Windows installer (`CLipp-*-Setup-x64.exe`) and `SHA256SUMS.txt` from **[GitHub Releases](https://github.com/Mastervert/CLipp/releases)**.
2. **Verify the download checksum (recommended)** in PowerShell:
   ```powershell
   Get-FileHash .\CLipp-1.1.0-Setup-x64.exe -Algorithm SHA256
   ```
   Compare the output hash against `SHA256SUMS.txt` from the same release.
3. **Windows SmartScreen Notice:** Because CLipp is a free, unsigned open-source release, Windows Defender SmartScreen may display *"Windows protected your PC"* on first run. After verifying the SHA-256 checksum, click **More info → Run anyway** to install.

---

## Privacy Guarantee

CLipp is **100% local and offline**:

- **Zero telemetry, zero analytics, zero cloud sync, and zero automatic update pings.**
- Static audit of `src/` confirms **no** outbound `fetch`, `net.request`, WebSocket, or update-checker calls exist anywhere in the application, and the renderer enforces `connect-src 'none'` in production CSP.
- The **only** external interaction occurs when you explicitly click **Open Link** on a saved clip, which validates that the URL strictly uses `http://` or `https://` before opening your default browser via `shell.openExternal`.

---

## Build from Source

Prerequisites: **Node.js 22+** on Windows (x64).

```powershell
git clone https://github.com/Mastervert/CLipp.git
cd CLipp
npm.cmd install
npm.cmd run dev
```

To build the Windows NSIS installer (`.exe` in `dist/`):

```powershell
npx.cmd tsc --noEmit
npm.cmd run build
npm.cmd run build:win
```

---

## Security & Contributing

- Please read [SECURITY.md](./SECURITY.md) for our cryptographic threat model and private vulnerability reporting instructions.
- Contributions are welcome under `GPL-3.0-only`; see [CONTRIBUTING.md](./CONTRIBUTING.md) before opening a pull request.
