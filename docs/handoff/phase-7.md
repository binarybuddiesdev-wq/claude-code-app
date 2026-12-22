# Phase 7 · Hardening and packaging

Built on 2026-12-23 at the owner's request, **before the reviewer accepted Phases 2
to 6**. Commits are local; the owner pushes.

## Built

- Per-user NSIS installer (`pnpm package`), the fuses of S6, the app's own icon.
- The packaged app exits when started with a remote-debugging switch.
- `docs/SECURITY-CHECK.md`, one row per control, and fixes for what it found: quit
  waits for stopping processes; delete waits for an attachment copy; GIF and WebP have
  the pixel limit; Settings says what a mode skips; the spellchecker is off (no red
  underlines while typing).
- `docs/USER-GUIDE.md`.

## For the reviewer

- Dev dependencies added: `electron-builder` 26.18.0, `@electron/fuses` 2.1.3.
- `e00da6d` alone fails the S42 test; `24915c3` fixes it.
- Contract tests were not run.

## Not done

- **Install test:** the installer was built and `win-unpacked` started; it has not been
  installed, used for a chat or uninstalled.
- Rows of the security check still PARTIAL or PENDING.
- A8 (chats not listed in the desktop app) still needs the owner's eyes.
