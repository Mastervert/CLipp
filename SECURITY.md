# Security Policy

## Local Threat Model & Cryptography

CLipp is designed as a **local-first, zero-network** clipboard manager for Windows:

- **Key Derivation:** Your master password is never stored on disk. CLipp derives a 64-byte key material block asynchronously using `node:crypto` **`scrypt`** (`N=16384`, `r=8`, `p=1`) with a random 16-byte salt (`vault_salt`) and splits it into:
  - a 32-byte **encryption key** (`encKey`) for **AES-256-GCM**, and
  - a 32-byte **MAC key** (`hmacKey`) for keyed **HMAC-SHA256** clip deduplication and password verification (`vault_verifier`).
- **Encryption at Rest:** Every clip body, custom clip heading, and folder name is encrypted with **AES-256-GCM** using a fresh random 12-byte IV (`v1:<ivHex>:<authTagHex>:<ciphertextHex>`). Tampered rows fail authentication tag verification.
- **In-Memory Protection:** Locking CLipp (`Lock Vault`, system sleep/screen lock, or idle timeout) zero-fills (`Buffer.fill(0)`) both keys in memory and clears decrypted clip state from the renderer.
- **No Password Recovery:** Because your password and derived keys are never stored on disk, a forgotten password cannot be recovered—only a full **Reset Vault** (which erases saved clips and folders) allows starting fresh.
- **Password Strength Recommendation:** While CLipp enforces a minimum master password length of **6 characters**, we strongly recommend using a **12+ character passphrase** to resist offline brute-force attacks if your local SQLite database file (`%APPDATA%\clipp\clipp.db`) is ever copied by an attacker.
- **Password Manager Clipboard Exclusion:** CLipp skips capturing clipboard entries marked with Windows exclusion formats (`ExcludeClipboardContentFromMonitorProcessing`, `CanIncludeInClipboardHistory`, `Clipboard Viewer Ignore`).
- **Electron Hardening:** All renderer windows run with `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, strict CSP (`connect-src 'none'` in production), navigation/popup lockdown, `mainFrame`-verified whitelisted IPC, and strict `http://`/`https://`-only link validation.

## Reporting a Vulnerability

**Please do not report security vulnerabilities in public GitHub issues.**

Report vulnerabilities privately through GitHub Security Advisories:  
**https://github.com/Mastervert/CLipp/security/advisories**

Include a clear description of the issue, reproduction steps, and potential impact. We will acknowledge reports promptly and coordinate a fix before public disclosure.
