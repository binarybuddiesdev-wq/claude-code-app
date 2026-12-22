# Phase 0 hand-off · project skeleton and security baseline

Commit range for review: `8a21b06..HEAD`.

## Built

- Window security (S1 to S5, S7, S9), `app://` loader, empty typed preload API (S14).
- `handle` IPC helper (S15), logger port and console logger, error types.
- ESLint layer rules, TypeScript projects, Prettier, Vitest, Playwright, the pnpm guard,
  pinned versions and the build allow-list (S41, S42), `pnpm gate` and `pnpm check:changed`.

## Checks

| Check | Result |
|---|---|
| `pnpm gate` | format ok, lint ok, types ok, unit 143 passed, 0 failed (9 files) |
| `pnpm test:e2e` | 11 passed, 0 failed |
| `pnpm dev` | page loads from the dev server; `require` and `process` undefined; `window.open` opens nothing; setting `location.href` does not navigate; no console errors or warnings |
| No console window | ok: checked by eye by the owner, `pnpm dev` started from a background shell |

The `pnpm dev` checks were run by a script over a remote-debugging port, not typed into
DevTools.

## Departures and notes

1. `.prettierignore` skips `docs/`, `.claude/`, `CLAUDE.md` and `README.md` (owner's
   decision), so Prettier does not rewrite hand-written documents.
2. No Playwright trace is recorded: context tracing hung the worker teardown with Electron
   left running. A screenshot is kept on failure.
3. The Electron adapters in `security.ts` (navigation guards, permission denials, CSP hook,
   protocol handler) are covered by end-to-end tests, not unit tests.
4. S41: nothing in the repo forces `--frozen-lockfile`; it is a manual rule.
5. A full reload that lands while the first `loadURL` is still in flight rejects it, and the
   app exits through the unhandled-rejection handler. Seen only when a test script forced
   it in development. Reviewer to say whether it needs handling.
6. For Phase 1: the installed CLI is now 2.1.355; the documents were tested on 2.1.347.
7. `README.md` still says "nothing built yet".

## Exempt from tests

`src/main/index.ts` (composition root), `src/main/ports.ts` and `src/shared/ipc.ts`
(types only), `src/preload/index.ts`, `src/renderer/app/App.tsx` and
`src/renderer/main.tsx` (placeholder and entry point; covered end to end).

## Runtime dependencies (S45)

`react`, `react-dom` (UI), `zod` (validation at the IPC and CLI boundaries).

## Project skills used

`developer`, `security-controls`, `verify-implementation`, `git-commit`.
