# Phase 1 hand-off · Claude bridge

## Task list (written before coding)

| # | Task | Source | Note from checking against `03-CLI-PROTOCOL.md` |
|---|---|---|---|
| 1 | Probe 2.1.355: unknown `--resume` id, no login, interrupt with stdin open, approval, message shapes | plan 7, 8; §4, §8 | Done first, so parsers are written from real output |
| 2 | `shared/chat.ts`: `ChatEvent`, `PermissionMode`, `ModelChoice`; `ports.ts`: locator, transport, session | 07 §4; 02 §6 | |
| 3 | `claude/args.ts`, `env.ts` | §2; S20, S21 | All §2 flags are still in `--help` |
| 4 | `claude/line-reader.ts` | §3 | 64 MB floor for a line |
| 5 | `claude/locate.ts` | §2; S19 | |
| 6 | `claude/transport.ts` (the plan's `process.ts`; 07 §3 names it) | §3; S18, S22 | |
| 7 | `claude/protocol.ts` | §4 to §7 | |
| 8 | `claude/session.ts` | 02 §7; §8; S23, S24 | |
| 9 | Contract tests, `pnpm test:contract`, coverage | plan 6; 07 §8 | `vitest related` must never start them |
| 10 | Record probe answers in `03`, update `TEST-MAP.md` | plan 7, 8 | |

Not in this phase: `claude/manager.ts` (Phase 4 task 6), "always allow" (Phase 3 task 4).

Commit range for review: `3631365..HEAD`.

## Built

`shared/chat.ts`, the bridge ports, and `main/claude/` (`args`, `env`, `line-reader`,
`locate`, `transport`, `protocol`, `session`). Nothing is wired into the app yet; the
first caller arrives in Phase 2.

## Checks

| Check | Result |
|---|---|
| `pnpm gate` | format ok, lint ok, types ok, unit 244 passed, 0 failed (16 files), bridge line coverage 99% |
| `pnpm test:contract` | 9 passed, 0 failed |
| No `claude.exe` left by the tests | ok: asserted by the last contract test |
| Unit checks named in the plan | ok: chunk boundaries, unknown type, forbidden flags, four variables removed |

## Probe answers (plan tasks 7 and 8)

The process survives an interrupt. Lost-session and missing-login output is recorded in
`03` §8.

## Departures and decisions for the reviewer

1. **Data model:** `notice` has an optional `AppErrorCode` (`02` §6 updated).
2. **Protocol:** an unreadable or unknown `control_request` is answered with an error.
3. `canAlwaysAllow` is always `false` until Phase 3 verifies `updatedPermissions`.
4. `user_message` has no attachment summaries yet (Phase 5).
5. `session` takes no `Clock`: nothing in it waits on time.
6. `transport.kill` ends the tree at once. The graceful quit of `02` §8 (interrupt, close
   stdin, wait 3 seconds) belongs to whoever handles quit, which is not wired yet.
7. **S19:** `locate` never searches the app's current directory or a relative `PATH`
   entry, but it does not know the chat's folder. A project folder that is on `PATH`
   as an absolute entry would be searched, after the profile install.
8. Contract tests add `--safe-mode` and drop `CLAUDE*` and `ANTHROPIC*` variables, so
   the owner's hooks and the surrounding session stay out of the run.
9. Fixtures were reduced from real output: paths, ids and account fields removed.
10. A test bug once ran the CLI in the repository with an empty folder path. The two
    files it wrote were deleted, and `args` now refuses such a path.

## Exempt from tests

`src/shared/chat.ts` (schemas and types), `src/main/ports.ts` (types).

## Dependencies

`@vitest/coverage-v8` 5.1.2 (dev), for the 90% line threshold on `main/claude/`.

## Project skills used

`developer`, `security-controls`, `manage-dependencies`, `verify-implementation`,
`git-commit`.
