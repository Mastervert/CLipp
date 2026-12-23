# Contributing to CLipp

Thank you for your interest in contributing to **CLipp**!

## License

CLipp is licensed under the **GNU General Public License v3.0 (`GPL-3.0-only`)**. By submitting a pull request, you agree that your contributions will be licensed under `GPL-3.0-only`.

## Local Development Setup

Prerequisites: **Windows 10/11 (x64)** and **Node.js 22+**.

```powershell
git clone https://github.com/Mastervert/CLipp.git
cd CLipp
npm.cmd install
npm.cmd run dev
```

## Security & Architecture Guidelines

All pull requests must preserve CLipp's security guarantees:

- **Strict Electron Isolation:** Keep `contextIsolation: true`, `nodeIntegration: false`, and `sandbox: true` on every `BrowserWindow`. Never enable `@electron/remote`.
- **Whitelisted & Validated IPC:** Every IPC channel must be declared in `src/shared/ipc-channels.ts`, validated in `src/shared/validators.ts` (both preload and main), verified with `assertTrustedSender(event)`, and gated with `assertVaultUnlocked()` for protected data/settings.
- **Plain-Text Rendering Only:** Never use `dangerouslySetInnerHTML`, `innerHTML`, or unescaped HTML rendering for clip content, clip headings, or folder names.
- **Parameterized SQL Only:** Never interpolate user input into SQL strings; use prepared statements in `src/main/db/`.
- **Safe External Links:** Never call `window.open` or pass unvalidated URLs to `shell.openExternal`; validate with `assertSafeHttpUrl` (`http://` and `https://` only).
- **No Outbound Network Calls:** Keep CLipp strictly local and offline.

## Required Checks Before Opening a PR

Run both checks from the repository root and ensure **0 errors**:

```powershell
npx.cmd tsc --noEmit
npm.cmd run build
```
