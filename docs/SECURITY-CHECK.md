# Security check

Audit of `04-SECURITY.md` §3 as §5 requires, taken on 2026-12-23. The gaps the first
pass found are fixed; the rows say what still has no proof.

- **PASS**: the code was read and the named test or manual step proves the control.
- **PARTIAL**: the control is not fully met, or part of it has no proof.
- **FAIL**: the proof fails.
- **PENDING**: needs the app installed.

`pnpm gate`, the end-to-end suite and `pnpm audit --prod` pass. Nothing has been
installed: the "unpacked build" is `dist/win-unpacked` from `pnpm package`.

Paths: code is under `src/`, tests under `tests/`. `sec` = `unit/main/security.test.ts`,
`e2e-sec` = `e2e/security-baseline.spec.ts`, `e2e-chat` = `e2e/chat.spec.ts`,
`ui` = `component/app.test.tsx`, `chan` = `unit/main/ipc/channels.test.ts`,
`session` = `unit/main/claude/session.test.ts`,
`svc` = `unit/main/services/services.test.ts`,
`att` = `unit/main/attachments/files.test.ts`.

## Electron window

| S | Control | Implemented | Proof | Status |
|---|---|---|---|---|
| S1 | Isolated, sandboxed window, no webview | `main/security.ts` | sec "sets every S1 preference…", "passes the S1 web preferences to the window constructor unchanged"; e2e-sec "the page has no Node globals", "the preload exposes only the typed api object" | PASS |
| S2 | UI only from `app://`, paths kept inside the build | `main/security.ts`; `main/index.ts` | sec `resolveAppAssetPath` cases; e2e-sec "loads the app from the app scheme", "a path outside the renderer folder is refused…" | PASS |
| S3 | CSP on every response | `main/security.ts`; `main/index.ts` | sec "returns exactly the S3 policy…", "never allows unsafe-inline or unsafe-eval for scripts"; e2e-sec "index.html is served with exactly the S3 policy", "a missing file is answered 404 with the policy attached" | PASS |
| S4 | Navigation and new windows blocked | `main/security.ts`; `main/index.ts` | sec "cancels navigation and redirects and opens no window"; e2e-sec "window.open opens nothing", "setting location.href is prevented…" | PASS |
| S5 | Every permission denied | `main/security.ts`; `main/index.ts` | sec "refuses every request and every check"; e2e-sec geolocation and notification requests | PASS |
| S6 | Electron fuses | `electron-builder.yml` | Manual, done on the unpacked build: `pnpm exec electron-fuses read --app <unpacked exe>` shows the five fuses as required | PASS |
| S7 | No DevTools or remote debugging when packaged | `main/security.ts`; `main/index.ts` | sec "disables DevTools in the packaged build"; `unit/main/security-debugging.test.ts`. Manual, done on the unpacked build: a start with `--remote-debugging-port` exits with code 1. Still to do by hand: the DevTools keys | PARTIAL |
| S8 | No OS scheme or file association, arguments ignored | No registration or `process.argv` read in `src/`; none in `electron-builder.yml` | Manual after install: no URL protocol or file association added | PENDING |
| S9 | Single instance | `main/index.ts` | e2e-sec "a second launch exits and opens no second window"; the handler takes no arguments (read) | PASS |

## Untrusted content

| S | Control | Implemented | Proof | Status |
|---|---|---|---|---|
| S10 | Content shown as text; one `innerHTML`, for highlighter output | `renderer/features/chat/Markdown.tsx`, `CodeBlock.tsx`, `ActivityStep.tsx` | ui "shows raw HTML as text and runs nothing", "escapes HTML inside a highlighted code block"; e2e-chat "a reply renders markdown…". ui "shows HTML in an input and a result as text" | PASS |
| S11 | No remote images | `renderer/features/chat/Markdown.tsx` | ui "shows a remote image as a link and loads nothing" | PASS |
| S12 | Links open outside, http and https only | `renderer/features/chat/Markdown.tsx`; `main/ipc/shell.ts` | chan "shell:open-external" opens/refuses; ui "opens web links outside the window…", "does not make a link of %s"; e2e-chat "a web link opens outside the window" | PASS |
| S13 | `openPath` never on a path from chat | `main/ipc/shell.ts`, `main/platform/shell.ts` | chan `shell:open-data-folder` rejects a path payload. Manual: search `src/` for `openPath`/`openFolder`; the only caller passes `userData` (done) | PASS |

## Renderer to main

| S | Control | Implemented | Proof | Status |
|---|---|---|---|---|
| S14 | Preload exposes typed functions only | `preload/index.ts` | e2e-sec "the preload exposes only the typed api object" | PASS |
| S15 | Every handler checks sender and payload | `main/ipc/register.ts`; `main/security.ts`; `main/index.ts` | chan "rejects a malformed payload", "rejects an untrusted sender" for every channel; sec `isTrustedSender` | PASS |
| S16 | Renderer supplies IDs, never paths or arguments | `shared/ipc.ts`; `preload/index.ts`; `main/attachments/files.ts` | chan malformed payloads; e2e-sec "a path typed by the page cannot be attached". A real drag-and-drop from Explorer is a manual step (not done) | PARTIAL |
| S17 | Only known settings, enumerated values | `shared/ipc.ts`; `main/store/settings-store.ts` | chan `theme:set`, `mode:set`, `model:set`, `effort:set`; `unit/main/store/settings-store.test.ts` rejects `bypassPermissions` | PASS |

## Running `claude.exe`

| S | Control | Implemented | Proof | Status |
|---|---|---|---|---|
| S18 | Absolute path, argument array, `shell: false`, text on stdin | `main/claude/transport.ts`; `main/claude/args.ts` | `args.test.ts` "builds the first start of a chat"; `protocol.test.ts` "keeps user text out of the line structure"; `transport.test.ts` "passes arguments as they are, with no shell" | PASS |
| S19 | Only a `claude.exe` from the profile or `PATH` | `main/claude/locate.ts` | `unit/main/claude/locate.test.ts` S19 cases; svc "asks for a claude.exe outside the chat's folder" | PASS |
| S20 | Forbidden arguments absent | `main/claude/args.ts` | `args.test.ts` "never produces a forbidden argument…", "refuses a session id that is not a UUID"; search of `src/` (done) | PASS |
| S21 | Four variables removed from the child | `main/claude/env.ts`; `transport.ts`; `locate.ts` | `env.test.ts`; `transport.test.ts` "does not pass NODE_OPTIONS to the process". The `--version` spawn uses `buildEnv` (read, not tested) | PASS |
| S22 | Process trees ended on quit | `main/index.ts`; `main/claude/manager.ts`; `transport.ts` | `transport.test.ts` "kills the whole process tree"; `manager.test.ts` "waits for a process that is already being stopped"; svc "disposes every session" | PASS |

## Approvals

| S | Control | Implemented | Proof | Status |
|---|---|---|---|---|
| S23 | Deny unless the user clicks Allow | `main/claude/session.ts`; `main/index.ts` | session "writes nothing to the CLI until an answer arrives", "denies the open request on dispose…", "…when the process dies"; svc "denies an open request when its chat is deleted". A question is sent only by a click (component "sends the one chosen on a click of Send, never from the keyboard"). Window close runs the same dispose; checked once by hand against the real CLI in Phase 3, no automated test | PARTIAL |
| S24 | Pending id, once | `main/claude/session.ts` | session "accepts an answer only once and only for a pending id"; svc "sends an answer to the chat's pending request, once" | PASS |
| S25 | Card shows exactly what will happen; safe file read | `renderer/features/approvals/ApprovalCard.tsx`, `visible.ts`, `DiffView.tsx`; `main/platform/text-files.ts`; `main/services/chat-service.ts` | ui "shows the complete command and every other field", "makes hidden characters visible", "shows what a write changes…"; `unit/main/platform/text-files.test.ts`; svc "reads only the file a pending request names"; session "sends the input unchanged with the answers added", "refuses an answer to a question that was not asked"; component "shows text that could mislead as escapes". Approval CSS has no truncation (read) | PASS |
| S26 | No default focus, keys do not allow, 500 ms delay | `renderer/features/approvals/ApprovalCard.tsx` | ui "does nothing for 500 ms…", "cannot be allowed from the keyboard", "cannot be always-allowed from the keyboard"; e2e-chat "a request is answered only by a click on its card" presses Enter and Space on a fresh card | PASS |
| S27 | Always allow: this chat, not commands | `main/claude/always-allow.ts`; `session.ts` | `unit/main/claude/always-allow.test.ts`; session "sends the suggested rule for this session only", "is not offered for %s with %j" | PASS |
| S28 | Mode always visible, switching explains | `renderer/app/ChatScreen.tsx`; `renderer/features/composer/ModeMenu.tsx` | ui "what a mode will no longer ask … is said under the choice in Settings"; the composer menu shows each description | PASS |

## Folder trust

| S | Control | Implemented | Proof | Status |
|---|---|---|---|---|
| S29 | No start in an untrusted folder | `main/services/chat-service.ts`; `main/store/workspace.ts`; `main/store/folder-store.ts` | svc "refuses an untrusted folder and starts no process"; `unit/main/store/workspace.test.ts`; `folder-store.test.ts` "keeps a folder and its trust across instances" | PASS |
| S30 | Prompt names path and risk | `renderer/features/folders/TrustDialog.tsx` | ui "asks before using a new folder, naming its path and the risk" | PASS |

## Attachments

| S | Control | Implemented | Proof | Status |
|---|---|---|---|---|
| S31 | Limits enforced before reading fully | `main/attachments/files.ts` | att "refuses %s", "holds at most ten"; an oversized image is refused after its first bytes (read) | PASS |
| S32 | Image type by leading bytes | `main/attachments/image-type.ts` | att "tells an image from another file by its first bytes", a text file renamed `.png` | PASS |
| S33 | Safe stored name, inside the folder, 40 MP cap | `main/attachments/safe-name.ts`; `files.ts` | att `safeName` cases, "refuses another name for Claude's credentials file", "declared size of the other image types"; the inside-the-folder check cannot be reached through `safeName` (read) | PASS |
| S34 | Attachments never executed or opened | `main/attachments/files.ts` | Manual: no spawn or `openPath` takes an attachment path (done) | PASS |
| S47 | Documents parsed in the window: nothing runs, is fetched or is followed | `main/attachments/document-type.ts`; `features/composer/pdf.ts`, `DocxPages.tsx`, `PptxPages.tsx` | att "measures what a zip really unpacks to"; app "draws a Word file in a frame without scripts"; e2e `chat` |

## Credentials, network, data, dependencies

| S | Control | Implemented | Proof | Status |
|---|---|---|---|---|
| S35 | Credential file never read | `main/attachments/files.ts`; `main/platform/text-files.ts` | att credentials cases; `text-files.test.ts` credentials cases; search of `src/` (done) | PASS |
| S36 | No network request by the app | No request code in `src/`; font bundled (`renderer/styles/tokens.css`) | sec "sets every S1 preference…" (spellcheck off). Manual, done on the unpacked build: no TCP connection by the app's own processes over 30 s after start. A chat was not sent during it | PASS |
| S37 | No listening port | No server in `src/` | Manual, done on the unpacked build: no TCP or UDP endpoint owned by the app's own processes over 30 s after start | PASS |
| S38 | Data only under `%APPDATA%\Claude Code App\` | `main/index.ts` | No test. Manual on the installed app (not done): after a chat with an attachment, data is only there | PARTIAL |
| S39 | No chat content in logs | `main/platform/logger.ts`; `main/ipc/register.ts`; `main/claude/session.ts` | `register.test.ts` "…logs its name only"; session "logs only the label of a line it ignores"; `platform/logger.test.ts` | PASS |
| S40 | Delete removes folder and index entry | `main/services/chat-service.ts`; `main/store/chat-store.ts` | `chat-store.test.ts` "deletes the folder and the entry"; svc "deletes a running chat and its process", "removes a chat only after its attachments are copied" | PASS |
| S41 | Exact versions, lockfile, frozen installs | `package.json`, `pnpm-lock.yaml` (committed) | `package-json.test.ts` "pins every dependency to an exact version"; README "Building the installer" uses `--frozen-lockfile`. Nothing enforces it | PARTIAL |
| S42 | Install-script allow-list | `pnpm-workspace.yaml` | `package-json.test.ts` "lets only electron run install scripts and fails on any other" | PASS |
| S43 | No high or critical audit finding | | Manual: `pnpm audit --prod` reported no known vulnerabilities. Repeat at release | PASS |
| S44 | Supported Electron major | `package.json` (45.7.0) | Manual: releases.electronjs.org/schedule gives 45 an end of life of 27 April 2027 (tentative). Repeat at release | PASS |
| S45 | Minimal, justified runtime dependencies | `package.json` `dependencies` (7) | Manual: hand-off notes phase 0, 2 and 3. The owner should confirm the approval that phase 3 asks for `diff` | PASS |
| S46 | Session files read only to import, never written | `main/claude/terminal-sessions.ts`; `main/services/import-service.ts`; `main/ipc/sessions.ts` | sessions "opens only session files…", "refuses a file with a second hard link", "refuses a project folder that is a link", "refuses a file over the limit…"; import "reads nothing until…", "refuses an id it did not list"; e2e `import` (source unchanged) |
| S48 | Anthropic's skills only as far as the user agreed | `main/claude/skill-source.ts`; `main/services/skills-service.ts` | unit `skills-service`, `skill-source`; e2e `skills` | PASS |
| S47 | Updates only on the user's clicks | `main/platform/updater.ts`; `main/ipc/updates.ts`; `electron-builder.yml` (`publish`) | updater "touches the updater only on a click, with nothing automatic", "refuses to download before a check, and to install before a download"; component `updates` "asks nothing until the user does" |
