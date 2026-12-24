---
name: verify-implementation
description: Use in Claude Code App after finishing a change and before committing, before saying work is done, after a review fix, and at phase hand-over. Says exactly which checks to run for what changed, so nothing is skipped and nothing unneeded is run.
---

# Verify implementation

Evidence before claims: never say "passing", "done" or "works" without having run the
check in this session. Run the narrowest check that covers the change. The full gate
runs once per phase. Source: `docs/07-CODE-DESIGN.md` §8.2.

Package manager is pnpm only. All commands run from the repo root.

## What changed → what to run

| What you changed | Run |
|---|---|
| Any source, test or script file | `pnpm check:changed` |
| Anything in `src/main/claude/` | `pnpm check:changed`, then `pnpm test:contract -- <the affected contract test file>` |
| A feature that has an end-to-end spec, or window, preload or security set-up | `pnpm check:changed`, then `pnpm test:e2e -- <that spec file>` |
| A repo-wide config (`package.json`, lockfile, `pnpm-workspace.yaml`, any tsconfig, ESLint, Prettier, Vite, Vitest or Playwright config) | `pnpm gate` (the changed-files script switches to it by itself and says so) |
| Documents or skills only (`*.md`) | `pnpm check:changed` |
| A review fix | `pnpm check:changed` only, unless the reviewer asks for more |

`pnpm check:changed` runs, on the files changed since the last commit: Prettier check, the check
that documents and skills match the repository (`docs`, always whole),
ESLint with cache, type-check of the TypeScript projects that contain a changed file,
and `vitest related` for the tests that import them.

## When

| Moment | Run |
|---|---|
| While working, and before every commit | the row above for what you changed |
| Phase hand-over | `pnpm gate` once, plus the end-to-end specs for that phase's features |
| Phase 7 | the complete end-to-end and contract suites once |

## Rules

- Do not re-run a check that already passed on files that have not changed since.
- Contract tests use the owner's plan quota. Run only the affected file, never in a
  loop, never as part of the gate. Use the `haiku` model and tiny prompts.
- Use the `dot` reporter. Read the details of failures only.
- A red check blocks "done". Fix the cause. Do not mute, skip, retry or weaken a test
  to get green.
- A failure with no assertion failure (a worker crash, a timeout, a process that never
  started) may be environmental: rerun that one file once with a single worker. If it
  fails again it is red.
- A test that fails only sometimes is a bug. Report it; do not rerun until it passes.
- If a check fails in a file you did not touch, say so and show it; do not ignore it
  and do not fix it silently inside an unrelated commit.

## Reporting

One line per check, plus the full text of any failure. Never paste a passing log.

```
format:   ok (6 files)
docs:     ok
lint:     ok (6 files)
types:    ok (node, shared)
unit:     23 passed, 0 failed (4 files)
e2e:      not run (no spec covers this change)
```

State plainly anything you did not run and why.

## Phase hand-over

After the checks above pass for the whole phase:

1. Everything committed (`git-commit` skill). Nothing pushed.
2. `docs/TEST-MAP.md` updated for everything the phase added, and `docs/HANDOFF.md` and
   `docs/NEXT.md` right for the next session.
3. `docs/handoff/phase-N.md` written: what was built, departures from the documents and
   why, files exempt from tests, anything skipped.
4. Message the reviewer with the commit range, the summary lines above, each check
   listed for the phase in `docs/06-PLAN.md`, and the departures.
5. Wait for the review. Do not start the next phase.
