# Test map

Which test covers each requirement (`07-CODE-DESIGN.md` §8.1). A row with no test says why.
Update it in the same commit as the code. State: end of Phase 0.

Files: **sec** `tests/unit/main/security.test.ts` · **reg** `tests/unit/main/ipc/register.test.ts` ·
**e2e** `tests/e2e/security-baseline.spec.ts` · **pkg** `tests/unit/tooling/package-json.test.ts` ·
**lint** `tests/unit/tooling/lint-rules.test.ts`.

## Features

| ID | Test |
|---|---|
| F1 | none yet: Phase 2 |
| F2 | none yet: Phase 2 |
| F3 to F5 | none yet: Phase 3 |
| F6 | none yet: Phase 2 |
| F7 | none yet: Phase 5 |
| F8, F9 | none yet: Phase 4 |
| F10, F11 | none yet: Phase 6 |
| F12 | none yet: Phase 2 |
| F13 | none yet: Phase 6 |

## Acceptance criteria

| ID | Test |
|---|---|
| A1 | none yet: Phase 2, installer part Phase 7 |
| A2, A5 | none yet: Phase 2 |
| A3, A4 | none yet: Phase 3 |
| A6 | none yet: Phase 5 |
| A7, A8 | none yet: Phase 4 |
| A9 | none yet: Phase 7 |
| A10 | manual comparison with screenshots: Phase 6 |

## Security controls

| ID | Test |
|---|---|
| S1 | sec (preferences object and window factory), e2e (no Node globals) |
| S2 | sec (path resolution), e2e (app scheme, outside path, missing file) |
| S3 | sec (policy text), e2e (exact header) |
| S4 | e2e (`window.open`, navigation). `will-redirect` has no test: no remote URL can be loaded to redirect |
| S5 | e2e (geolocation, notification) |
| S6 | none yet: Phase 7 packaging |
| S7 | sec (`devTools` off when packaged). Packaged-build check: Phase 7 |
| S8 | manual: the code registers no OS scheme or file association and reads no arguments. Installer check: Phase 7 |
| S9 | e2e (second launch exits, one window) |
| S10 to S13 | none yet: Phase 2 |
| S14 | e2e (only the typed api, no `ipcRenderer`) |
| S15 | reg (sender and payload), sec (`isTrustedSender`). Per channel: from Phase 2 |
| S16, S17 | none yet: no channels before Phase 2 |
| S18 to S22 | none yet: Phase 1 |
| S23 to S28 | none yet: Phase 3 |
| S29, S30 | none yet: Phase 2 |
| S31 to S34 | none yet: Phase 5 |
| S35 to S37 | none yet: network and credential checks, Phase 7 |
| S38, S40 | none yet: Phase 4 |
| S39 | reg (logs error names only), `tests/unit/main/platform/logger.test.ts` |
| S41 | pkg (exact versions). Committed lockfile and `--frozen-lockfile` installs: manual |
| S42 | pkg (allow-list and `strictDepBuilds`) |
| S43, S44 | manual at release: Phase 7 |
| S45 | manual: justified in each hand-off note |

## Error codes

| Code | Test |
|---|---|
| `INVALID_REQUEST`, `UNTRUSTED_SENDER`, `INTERNAL` | reg |
| `NOT_FOUND`, `IO_ERROR` | `tests/unit/shared/errors.test.ts` (constructor only; no producer yet) |
| All other codes | none yet: no producer; arrives with the phase that returns them |

## Event kinds and IPC channels

No `ChatEvent` kinds and no IPC channels exist yet (Phases 1 and 2).

## Tooling rules

| Rule | Test |
|---|---|
| Layer boundaries, test hygiene, forbidden constructs (07 §2, §8.1, §10) | lint |
| pnpm only (rule 13) | pkg, `tests/unit/scripts/require-pnpm.test.ts` |
| Targeted checks (07 §8.2) | `tests/unit/scripts/changed-files.test.ts`, `tests/unit/scripts/check-changed.test.ts` |
