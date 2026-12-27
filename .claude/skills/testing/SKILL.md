---
name: testing
description: Use in Claude Code App when writing or changing a test in tests/, when a test fails or fails only sometimes, or when an end-to-end spec passes alone and fails in the suite.
---

# Testing

The rules are `docs/07-CODE-DESIGN.md` §8 and §8.1; if they differ from this file, they
win. This skill holds where things go and the traps this repo has already hit.

## Where a test goes

| What | Folder | Fake only |
|---|---|---|
| Logic, services, stores, IPC handlers | `tests/unit/` | the ports, with `tests/fakes/` |
| React components | `tests/component/` | `renderer/api.ts` (`fake-api.ts`) |
| The app in a window | `tests/e2e/` | the CLI (`scripted-transport.ts`) |
| Real `claude.exe` | `tests/contract/` | nothing; uses plan quota |

Add the row to `docs/TEST-MAP.md` in the same commit. No `vi.mock` of Node or Electron.

## End to end

- `pnpm test:e2e -- tests/e2e/<spec>.ts` builds with `--mode e2e` first.
- All specs in a worker share **one app** (`fixtures.ts`). Leave it as you found it: on
  the new-chat screen, dialogs and menus closed, extra windows closed, settings put back.
  A spec that passes alone and fails in the suite usually broke this.
- The app gets a throwaway data folder. Never point a test at the real one.
- CI has no Claude Code. The fixtures give the app a home with an empty `claude.exe` and the
  build answers its version, so a test that launches its own app sets `USERPROFILE` too, or
  it passes here and fails there.
- A test that uses Copy overwrites the real clipboard.

## The real app with the real Claude Code

The scripted CLI proves nothing about waiting times or about how Claude reacts. For a change
to the chat, also try it for real: a throwaway project folder, the `haiku` model, short
prompts, a build in its own folder (`pnpm exec electron-vite build --outDir <folder>`).
Remove the folder and the sessions you made afterwards.

`out/` is shared: any other build replaces the end-to-end one, and the specs then talk to the
real Claude Code. If they fail oddly, `grep -c "Fable 9" out/main/index.js` must print 1.

No connection: start the app with `HTTPS_PROXY` on a dead port; the system's network stays
as it is. A very long chat: repeat messages into a saved chat's `events.ndjson`.

A document for a preview: build it in code (`tests/support/documents.ts`). After changing a
`tsconfig` include, delete `.eslintcache` if lint says a file is in no project.

## Flaky tests

A test that fails sometimes is a bug. Do not rerun it until green or raise a timeout.

| Cause seen here | Fix |
|---|---|
| `expect.poll` or `waitFor` with a deadline around work that writes files | await a promise the code or fake resolves |
| A slow fake that held a request before running it: one sent before `page.reload()` was refused, and the next test found the setting not restored | delay the reply, not the request (`tests/fakes/slow-ipc.ts`) |
| A spec expecting files-made cards in the app's own folder, right after `incognito` used it: none are shown then (F31), and only time between specs hid it | work in a folder of its own |
| A test that passes in `check:changed` and times out only in the full gate, where coverage slows it several times | make it cheaper: fewer repeats, fewer clicks in a loop, no huge line counting |
| A page loaded with `React.lazy` | import it in `beforeAll`, then await its heading |
| More Vitest workers than physical cores | keep `maxWorkers: "50%"` |
| The screen moves before the main process has the change (a switch, then closing the window) | `await` the same `window.claudeCodeApp` call again; it answers once applied |

On a small machine, run one heavy check at a time: parallel Vitest, `tsc` and ESLint
runs slow each other enough to cause timeouts.
