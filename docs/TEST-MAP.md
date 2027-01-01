# Test map

Which test covers each requirement (`07-CODE-DESIGN.md` §8.1). A row with no test says why.
Update it in the same commit as the code. Each control's evidence and status are in `SECURITY-CHECK.md`.

Files: **sec** `tests/unit/main/security.test.ts` · **reg** `tests/unit/main/ipc/register.test.ts` ·
**e2e** `tests/e2e/security-baseline.spec.ts` · **pkg** `tests/unit/tooling/package-json.test.ts` ·
**lint** `tests/unit/tooling/lint-rules.test.ts` ·
**bridge** `tests/unit/main/claude/*.test.ts` · **contract** `tests/contract/cli.test.ts` ·
**ui** `tests/component/app.test.tsx` · **chat** `tests/e2e/chat.spec.ts` ·
**svc** `tests/unit/main/services/services.test.ts` ·
**chan** `tests/unit/main/ipc/channels.test.ts` ·
**store** `tests/unit/main/store/folder-store.test.ts` ·
**reducer** `tests/unit/renderer/apply-event.test.ts`.

## Features

| ID | Test |
|---|---|
| F1 | ui, chat, svc, store, `tests/unit/main/store/workspace.test.ts` |
| F2 | ui, chat, reducer, `reveal` (typing effect), `renderer/drafts` and e2e `drafts` (unsent text) |
| F4 | ui, chat, reducer, svc, `diff-rows`, `claude/session` (`always-allow`) |
| 05 §5 diff | component (rows, hidden characters), `diff-rows` (word differences), `highlighted-lines` (lines and marks of highlighted code, language from the file name) |
| F3 | component (rows, diff, long output and written file, line counts, folding, start-up and closing scripts), reducer, `claude/session` (script counts, finishing, retries), component (retry line, plan as exact text) |
| F5 | ui, svc, `store/settings-store`, channels, args, session |
| F10 | ui, svc, `store/settings-store`, channels, args |
| F6 | ui, chat, reducer, bridge `session`, contract |
| F7 | component `attachments` (tiles), component (previews), `attachments/files` (previews), `claude/session`, svc, channels, ui, e2e `chat` (previews, PDF tile) |
| F8, F9 | `store/chat-store`, svc (`ChatService`, `ChatHistory`), channels, ui, `renderer/chat-groups` |
| F11 | `store/settings-store`, channels, ui |
| F12 | ui, chat (missing install), svc |
| F13 | `store/settings-store`, channels, ui |

## Acceptance criteria

| ID | Test |
|---|---|
| A1 | manual: the owner checks that no console window appears. Installer part: Phase 7 |
| A2, A5 | chat (scripted), contract; checked by hand once against the real CLI in Phase 2 |
| A3, A4 | ui (approval card), chat (answered only by a click), contract (Deny leaves no file) |
| A6 | `attachments/files`, `claude/session`, contract (image input); checked by hand with the real CLI in Phase 5 |
| 02 §3 process limits | `claude/manager` (idle, three at once, the waiting ones outside both) |
| 02 §3 the pool | `services` (two waiting, spare started once the first is ready, handed to New, never one with a message, the window not kept waiting, replaced for another folder, plugin change or outside change), component (held by New), `claude/inventory` (asks ahead only for what was never kept) |
| 02 §3 setup stamp, kept lists | `claude/setup-stamp`, `claude/inventory` (lists kept under another setup asked again), component ("/" and "+" ask again once a run), `claude/locate` (version kept until the file changes) |
| 05 §7 contrast | `main/contrast` (tokens) |
| A7, A8 | A7: `store/chat-store`, svc (reopen and resume), checked by hand in Phase 4. A8: not checked, the owner looks in the desktop app's chat list |
| A9 | `SECURITY-CHECK.md`: some rows are still partial or pending |
| A10 | manual comparison with screenshots: started in Phase 2, completed in Phase 6 |

## Security controls

| ID | Test |
|---|---|
| S1 | sec (preferences object and window factory), e2e (no Node globals) |
| S2 | sec (path resolution), e2e (app scheme, outside path, missing file) |
| S3 | sec (policy text), e2e (exact header) |
| S4 | e2e (`window.open`, navigation). `will-redirect` has no test: no remote URL can be loaded to redirect |
| S5 | e2e (geolocation, notification) |
| S6 | manual on the unpacked build |
| S7 | sec, `tests/unit/main/security-debugging.test.ts`, manual on the unpacked build. DevTools keys: by hand, not done |
| S8 | manual after install: not done |
| S9 | e2e (second launch exits, one window) |
| S10, S11 | ui, chat |
| S12 | ui, chat, chan |
| S13 | chan (`shell:open-data-folder` takes no path; `attachments:open` takes ids), `attachments/files` (what is opened: recorded place, ending, first bytes, links, never an attached file), manual search of `src/` |
| S14 | e2e (only the typed api, no `ipcRenderer`) |
| S15 | reg (sender and payload), sec (`isTrustedSender`), chan (each channel) |
| S16 | chan (ids only; the renderer sends no path) |
| S17 | chan, `store/settings-store` |
| S18 | bridge `transport` (argument array, real process), `protocol` (user text stays inside one JSON line) |
| S19 | bridge `locate` |
| S20 | bridge `args` |
| S21 | bridge `env` |
| S22 | bridge `transport` (process tree), contract (none left running). App quit: manual |
| S23, S24 | bridge `session`, svc, ui, chat; contract (Deny leaves no file) |
| S25, S26 | ui, chat, `platform/text-files`, `diff-rows`, channels |
| S28 | ui |
| S27 | protocol session (`always-allow`), ui |
| S29, S30 | ui, chat, svc, store, `tests/unit/main/store/workspace.test.ts` |
| S31 to S34 | `attachments/files` (S31 to S33, the sent copy: links, size); S34: manual |
| S47 | `attachments/files` (ending, first bytes, real unpacked size), component (frame, links), unit `chart-labels` (grouped chart categories drawn, not lost), unit `pdf-search` (places, limits), e2e `chat` |
| 05 §7 keys, dialog owner, window titles, the line under the box | `platform/menu`, `platform/dialogs`, component, e2e `windows` (title), e2e `layout` (200% zoom, smallest window) |
| "+" menu Memory, connectors | unit `env`, `services` (chats without memory), component (tick, third list) |
| F7 download, "+" menu | `attachments/files` (saving a copy), component (download, Plugins list), e2e `chat` |
| S35 to S37 | S35: `attachments/files`, `platform/text-files`. S36, S37: manual on the unpacked build |
| S38, S40 | `store/chat-store`, svc (S40). S38: manual on the installed app, not done |
| S39 | reg (logs error names only), `tests/unit/main/platform/logger.test.ts` |
| S41 | pkg (exact versions). Committed lockfile and `--frozen-lockfile` installs: manual |
| S42 | pkg (allow-list and `strictDepBuilds`) |
| S43, S44 | manual, repeated at release |
| S45 | manual: justified in each hand-off note |

## Error codes

| Code | Test |
|---|---|
| `INVALID_REQUEST`, `UNTRUSTED_SENDER`, `INTERNAL` | reg |
| `CLAUDE_NOT_FOUND` | bridge `locate`, `session` |
| `CLAUDE_NOT_LOGGED_IN` | bridge `session` (recorded output) |
| `SESSION_LOST` | bridge `session`, contract |
| `SESSION_BUSY` | bridge `session` |
| `NOT_FOUND` | bridge `session` |
| `IO_ERROR` | `store/folder-store`, `store/workspace`, `services/section-service` |
| `FOLDER_NOT_TRUSTED` | svc, bridge `locate`, ui |
| All other codes | `ATTACHMENT_*`: `attachments/files`. `CHANGE_FAILED`: ui (the producer in `claude/inventory` has no test) |

## Event kinds and IPC channels

Each kind has its converter or session test in bridge (`protocol`, `session`) and its
view in **reducer**. Every IPC channel has its accepted and rejected payload in **chan**.

| Kind | Also in contract |
|---|---|
| `user_message`, `status`, `thinking` | |
| `assistant_text`, `assistant_text_delta`, `tool_call`, `tool_result` | yes |
| `approval_request`, `approval_answer`, `turn_end`, `notice` | yes |

## CLI message shapes (`03-CLI-PROTOCOL.md`)

| Shape | Contract | Recorded fixture (`tests/fakes/fixtures/`) |
|---|---|---|
| Text turn, deltas, second turn | yes | `interrupt`, `approval-denied` |
| Image input | yes | none: it is an outgoing message, covered by `protocol` |
| Approval allow and deny | yes | `approval-denied` |
| Question and its answer | yes | none: the scripted CLI and `protocol` hold the shape |
| Interrupt | yes | `interrupt` |
| Set mode, set model | yes | none: replies are checked live |
| Resume, lost session | yes | `lost-session` |
| Missing login | no: it would need a logged-out machine | `not-logged-in` |

## Tooling rules

| Rule | Test |
|---|---|
| Layer boundaries, test hygiene, forbidden constructs (07 §2, §8.1, §10) | lint |
| pnpm only (rule 13) | pkg, `tests/unit/scripts/require-pnpm.test.ts` |
| Targeted checks (07 §8.2) | `tests/unit/scripts/changed-files.test.ts`, `tests/unit/scripts/check-changed.test.ts` |
| Release: tag, version and changelog agree | `tests/unit/scripts/check-release.test.ts`; the workflows run only on GitHub |
| README download button names a file the release makes | `tests/unit/scripts/release-download.test.ts`; Dependabot runs only on GitHub |
| Documents and skills match the repository (rule 15) | `tests/unit/scripts/check-docs.test.ts`, `tests/unit/scripts/check-commit.test.ts`; the hook files by hand |
| The check before a push looks like CI (07 §8) | `tests/unit/scripts/check-ci-like.test.ts`; the script itself by each push |
| S4, S5, S10, S16, S18, S21, S22, S28, S40 | named tests in `docs/SECURITY-CHECK.md` |
| F14, F15, F16, F17 | `renderer/navigation`, `renderer/ago`, `store/chat-store`, channels, ui |
| F18, F22 | `services/services` (message times), ui |
| F45 | `platform/text-files` (links, secrets, limits), `services/services`, component `app` |
| F49, S51 | `services/undo-service`, `services/services` (recorded, incognito, held idle), `claude/session` (rewind), `claude/env`, `platform/text-files` (digest), component `meter-and-changes`, e2e `step-files`, contract `cli` (a real rewind) |
| F48 | `stores/panel`, component `meter-and-changes`, e2e `step-files` |
| F47 | `stores/panel`, `services/step-files`, component `meter-and-changes`, e2e `step-files` |
| F46 | `platform/editor`, `platform/text-files` (locate), `services/step-files`, `services/step-path`, `services/services`, component `meter-and-changes` |
| F44 | `renderer/next-chat`, component `app` (keys and list) |
| F43 | `services/chat-markdown`, component `app` (menu item), e2e `chat` (file written) |
| F42 | component `app` (count, next, Escape), e2e `chat` shares its marking |
| F22 | `services/services` (connector switches: other processes renewed, only a listed name), component `app` (tick), contract `cli` |
| F19 | `store/chat-store` (project store), `claude` session instructions, ui |
| F20, S16 | `claude/inventory`, `ipc/plugin-add` (https only, native confirm for add and install), channels, ui, e2e S14, e2e `plugins` (the question belongs to the window) |
| F20 icons | `attachments/plugin-icon` (PNG only, size and pixel caps, junctions and network folders refused), `claude/inventory` |
| F21 | `services/schedule-service` (next run, due, missed, busy), `services/services` (own chat), channels, ui |
| F23 | ui (slash menu: filter, keys, send) | |
| F13, F24 | ui (sections, name greeting, send key, Escape after Delete all), channels, `store/settings-store` |
| F25 | `claude/inventory` (only limits are read), channels, `usage-text`, component, e2e `settings` |
| F15 | `model-order`, `catalog-cache` |
| F6 while starting | `claude/session` (ends at once, another process gets ready, nothing left at quit) |
| F35 | component `queue` (sent after the reply, also in another chat; edit, remove, taken back after Stop), e2e `chat` |
| F23 | `app-commands`, component, e2e `settings` |
| F29 | `arrange`, component, e2e `sidebar` |
| F30 | `data-service`, `data-files`, `background`, e2e `background` |
| F31 | `args`, component, e2e `incognito` |
| F28 | `account`, `services`, component, e2e `settings` |
| F29 new window, link | `chat-windows`, `chat-link`, channels, e2e `windows` (own window, frame follows the theme) |
| F15 Code settings | `archive`, `services` (folders), e2e `code-settings` (rows, 200 % zoom) |
| F28 reply language | `services` (instruction line), component (account menu), e2e `language` |
| F27 | `single-key`, component, e2e `settings` |
| F26 | `app-commands`, component, e2e `settings` |
| F32 | `services/section-service` (order, taken names, limit, damaged file), `arrange`, `data-service`, channels, component (menu, dialog, rename, delete, focus), e2e `sidebar` (kept on disk, long name, whole menu in a low window), e2e `windows` (made in a chat's own window) |
| F33 | component (hide, More menu, open page, Done and Escape), e2e `sidebar` (every page hidden, still reached, kept after a reload) |
| F36 | `claude/protocol` (questions read, unusable input left to the plain card), `claude/session` (answers added, unasked question refused), component (delay, mouse only, several questions, skip, escapes), e2e `questions`, contract (the answer reaches Claude) |
| S46 | `claude/terminal-sessions` (nothing but `projects\<folder>\<uuid>.jsonl`; links, hard links, network folders, over the limit; hostile and cut lines), `services/import-service` (nothing read before asked, only listed ids, a folder used only if already trusted), e2e `import` (the source file unchanged) |
| F34 | `claude/terminal-sessions` (titles, conversion, rewound prompts, compaction), `services/import-service`, `services` ChatService (copy started, copied again, lost, waits for a folder), `store/chat-store`, `claude/args`, component `import`, e2e `import`, contract (a copy is continued, the first session is unchanged) |
| F37 | `platform/updater` (nothing before a click, each step only after the one before, pre-releases only from 0.x), component `updates`, e2e `updates` |
| F38 | `claude/protocol` (the line an edit began on), contract (the real CLI gives it), `renderer/changes` (per turn, failed and unfinished left out), component `meter-and-changes`, e2e `meter` |
| F39 | `claude/meter` (limits, context percent), component `meter-and-changes`, e2e `meter`, contract (the real CLI reports both) |
| F41 | `attachments/made-files`, `attachments/files` (keep, origin), `services` (after the turn, none for a deleted chat), `claude/session` (what every chat is told, the app's Python), component `made-files` (cards, panel, "Open in"), component `sheets` (Excel), `renderer/read-sheets` and e2e `chat` (the worker is ended; an endless file), `platform/bundled-python`, e2e `made-files` and `chat` (Excel under the content policy). Opening in a real program and the installed Python: manual |
| S49 | `attachments/made-files` (links not followed), `attachments/files` (made-up ids, the credentials file) |
| S50 | `tests/unit/scripts/fetch-python.test.ts` (pinned bytes, no path out of the folder), `platform/bundled-python`, `claude/session` (the path is only told) |
| F40 | `claude/skill-source`, `services/skills-service`, `platform/find-git`, component `skills`, e2e `skills`, contract `skills` (the real source added, installed and updated) |
| S48 | `services/skills-service` (nothing before a click, one yes per install, once a day, code-running groups left), `claude/skill-source` (only Anthropic's repository, plain groups), e2e `skills` |
| S47 | `platform/updater` (nothing automatic, no downgrade, no logger, no install id, processes ended first) |
