# 02 · Architecture

## 1. Approaches considered

| Approach | Verdict | Reason |
|---|---|---|
| **Electron app that runs `claude.exe` directly** | **Chosen** | All TypeScript, like the owner's other projects. Nothing to install beyond Node and pnpm, which are present. Opens no network port. The CLI protocol was tested on this machine. |
| Tauri (Rust) app | Rejected | Smaller app and good default security, but Rust and the Microsoft C++ build tools are not installed on this PC, and the work the backend does (start a process, pass JSON lines) gains nothing from Rust. Electron reaches the same security level with the controls in `04-SECURITY.md`. |
| Web app in a Podman container | Rejected | A container is a separate Linux machine: it has no access to the Windows Claude Code install, its login, or the user's project folders and tools without mounting all of them. |
| Local web app in a browser tab | Rejected | Needs a local HTTP server on a port, which other programs and web pages on the PC could reach. A desktop window with internal messaging has no port. |
| Claude Agent SDK instead of the raw CLI | Rejected for now | Adds a dependency that bundles its own copy of Claude Code, and Anthropic's docs steer SDK builders towards API keys. Kept as the fallback if the raw protocol breaks (see `03-CLI-PROTOCOL.md` §9). |
| Separate Claude config folder for the app (`CLAUDE_CONFIG_DIR`) | Rejected | It would also move the login, so the user would log in twice, and the user's plugins, skills and settings would not apply. |

## 2. Stack

Pin exact versions of the latest stable releases at the time Phase 0 starts. Where the
latest release of one tool is outside the supported range of another tool this design
requires, pin the newest version every required tool supports and record it in the
hand-off note. Never force a version past a declared peer range.

Known case: TypeScript is pinned to the newest 6.x because typescript-eslint, which the
type-aware lint rules in `07-CODE-DESIGN.md` §10 need, does not yet support TypeScript 7.
Revisit when it does.

| Layer | Choice |
|---|---|
| Shell | Electron |
| Build | electron-vite (Vite for main, preload and renderer) |
| Language | TypeScript, strict |
| UI | React |
| Styling | Plain CSS with CSS variables for design tokens, CSS modules per component |
| Markdown | react-markdown + remark-gfm (no `rehype-raw`) |
| Code highlighting | highlight.js, languages loaded on demand |
| File previews | pdfjs-dist (PDF), docx-preview (Word), @aiden0z/pptx-renderer (slides; brings echarts and jszip), xlsx (Excel; from SheetJS's own site, as S41 says), each loaded on first use; bundled, so dev dependencies |
| Document runtime | Python (embeddable package from python.org) with python-docx, python-pptx, openpyxl, XlsxWriter, reportlab, pypdf, Pillow, lxml and defusedxml, shipped beside the app (F41, S50) |
| Diff | `diff` package for line diffs, rendered by an own component |
| Validation | zod |
| Tests | Vitest (unit, contract), Playwright for Electron (end to end) |
| Packaging | electron-builder, NSIS per-user installer, `@electron/fuses` |
| Updates | electron-updater, from this repository's GitHub releases, only on a click (owner, 2026-12-26). Its `semver` has a moderate advisory (slow version ranges), which release data from this repository cannot reach |
| Package manager | pnpm |

Do not add a UI component library, a state library or a database in the first release.
Renderer state uses the small store pattern in `07-CODE-DESIGN.md` §7.

## 3. Processes

```
┌──────────────────────── Electron ────────────────────────┐
│  Renderer (sandboxed, no Node)   ◄── preload bridge ──►  │
│  React UI                                                │
│                                   Main process (Node)    │
│                                   ├─ ipc/      validated channels
│                                   ├─ claude/   spawn + protocol
│                                   ├─ store/    chats, settings, folders
│                                   └─ attachments/
└──────────────────────────────────────┬───────────────────┘
                                       │ stdin / stdout, one JSON object per line
                              claude.exe  (one per active chat, cwd = chat folder)
```

- The renderer never touches the file system, never spawns anything and never sees a
  file path it did not get from the main process.
- The main process owns everything that has effects.
- One `claude.exe` process per active chat; it stays alive between messages.
- **The pool.** Starting a process takes many seconds, because every one runs the user's
  plugin start-up scripts before it answers, and nothing lets two chats share that work
  (measured 2026-12-25: `/clear` in a running process runs them again). So main keeps 2
  processes started and waiting for a first message: from the moment the app opens a new
  chat screen or a saved chat, and topped up as soon as a message uses one. The one on screen
  starts at once and the spare once the one before it is ready, which its answer to
  `initialize` says (it comes just after the scripts end). Starting both together made the
  first wait longer: a median of 15.8 s against 11.0 s alone, 6 runs each on the owner's
  PC. Each holds about 225 MB.
- "New" is handed a waiting one. One of them is what "New" would start (the chosen folder,
  no project); the other may be the one on screen, for a project or an incognito chat. A
  waiting chat is handed out only if it is still alive and would be started the same way now
  (folder, program, project, instructions, memory and the setup stamp below). A chat that
  has had a message is no longer waiting, so two messages never meet in one chat. Choosing
  another folder replaces both. Changing a plugin or connector replaces them at once, and
  removing a folder ends the ones in it. None is started once the app is quitting (S22).
- Still slow, and why: a message sent before its process is ready (about 10 s after opening
  the app or choosing another folder) waits for the rest of the scripts, and so do new
  chats started faster than the pool refills. Only fewer or faster start-up scripts shorten that.
- The setup stamp is the modification times of the user's `settings.json`, the register of
  installed plugins and the skills folder; their content is never read (S35). The
  marketplace register is left out: Claude Code rewrites it by itself. A
  different stamp means plugins or skills were changed outside the app: the waiting processes
  are replaced and the kept lists of the Plugins page are not used. Connectors are kept in a
  file Claude Code rewrites all the time, so they are not stamped: the "+" and "/" menus
  show the kept list and ask again once each time the app runs.
- Nothing else is started while the app opens: every `claude.exe` runs the user's start-up
  scripts, and several at once made the first reply take 41 s instead of 14 s (measured
  2026-12-24). The Plugins and Usage pages show what was last kept and refresh when opened;
  only what was never kept is asked for in the background, 30 s after the start.
- A process is stopped when its chat has been idle for 10 minutes, when the chat is
  deleted, or when the app quits. At most 3 run at once; starting a fourth stops the one
  idle longest. A process that is mid-reply or waiting for approval is never stopped by
  the idle rule. The 2 waiting for a first message are outside both rules: they are not
  idled out and are not among the 3, so up to 5 can run.

## 4. Source layout

See `07-CODE-DESIGN.md` §3, the only place that lists it.

## 5. IPC between renderer and main

The preload exposes one object, `window.claudeCodeApp`, with typed functions. Each maps to one
channel. Every request is validated in main with the zod schema from `src/shared/ipc.ts`
before anything happens. The renderer identifies chats and folders by ID only.

Requests (renderer → main):

| Function | Purpose |
|---|---|
| `health.check()` | F12 result |
| `folders.pick()` | Opens the native dialog in main; returns `{folderId, name, path, trusted}`, or null when cancelled |
| `folders.listRecent()` / `folders.trust(folderId)` | Recent list, record trust |
| `chats.list()` / `chats.search(query)` | Sidebar data |
| `mode.get()` / `mode.set(mode)` | The permission mode (F5), kept in `settings.json`; applies to open chats |
| `chats.create({folderId, heldChatId})` | New chat; returns the chat. `folderId` null means the app's workspace (F1). `heldChatId`: the waiting chat to use again if it still fits (§3) |
| `chats.open(chatId)` | Stored events, status, mode, folder id and whether it is read-only; work cut off by a quit is closed. The mode is the stricter of the saved and the current one |
| `chats.rename(chatId, title)` / `chats.delete(chatId)` | |
| `chats.send(chatId, text, attachmentIds)` | Sends a message |
| `chats.stop(chatId)` | Interrupt |
| `model.list()` | Model names with versions and effort levels, and the commands for `/` (F23), from the started process |
| `effort.get()` / `effort.set(effort, chatId)` | As the model (F10) |
| `model.get()` / `model.set(model, chatId)` | The model (F10): the shown chat and new chats, kept in `settings.json` |
| `undo.preview(chatId, checkpoint)` | The files Undo would change, and those that stop it (F49, S51) |
| `undo.run(chatId, checkpoint)` | Checks again, puts copies in the Recycle Bin, then rewinds |
| `steps.read(chatId, toolUseId)` | The text now in the file of a recorded step (F47, S13); main picks the path |
| `steps.openInEditor(chatId, toolUseId)` | Opens the file of a recorded step in VS Code or Notepad (F46, S13); main picks the path |
| `approvals.currentFile(chatId, requestId)` | The file of a pending Write or Edit, for the diff; main picks the path |
| `approvals.answer(chatId, requestId, decision)` | `allow`, `allowAlways`, `deny` + reason, or `answer` + the answers to a question |
| `attachments.pick()` | Native multi-file dialog; adds each file |
| `attachments.addFile(file)` | A dropped or pasted file; the preload sends its path, or its bytes when it has none |
| `attachments.preview(attachmentId, chatId?)` | What a file looks like (F7); a document comes as bytes. With `chatId`, a sent file, read from that chat's folder |
| `attachments.save(attachmentId, chatId?)` | A copy, written where the user picks in a save dialog |
| `attachments.remove(attachmentId)` | Chosen files wait in main until sent, ten at most; they are copied into the chat's folder on send |
| `chats.setFlag(chatId, flag, value)` | F15: `isPinned` or `isArchived` |
| `theme.get()` / `theme.set(theme)` | F11, kept in `settings.json`, applied to the window by main |
| `shell.openDataFolder()` / `shell.openExternal(url)` | Fixed target; scheme-checked URL |
| `shell.copyText(text)` | Copy buttons (F2). S5 denies the renderer's clipboard permission, so main writes it, only on a click |

Events (main → renderer), one channel `chat:event`, payload `{chatId, event}`:
`ChatEvent` is the app's own normalised event (see §6), never a raw CLI line.

## 6. Data storage

Everything lives under `%APPDATA%\Claude Code App\` (Electron `app.getPath('userData')`).

```
settings.json                 theme, default model, default mode
folders.json                  [{id, path, name, trusted, lastUsedAt}]
workspace.json                {path}: the app made this workspace folder (S29)
chats/
  index.json                  [{id, sessionId, title, folderId, createdAt, updatedAt,
                                model, mode, effort, sessionLost, isHeld?, …}]
  <chatId>/
    events.ndjson             append-only, one ChatEvent per line
    attachments/<uuid>-<safeName>
    sent/<uuid>.json          name and SHA-256 of each sent file (S33)
```

- `chatId` and `sessionId` are UUIDs generated by the app. `sessionId` is what Claude
  Code uses (`--session-id` on the first run, `--resume` afterwards).
- **The app's `events.ndjson` is what the UI renders from**, never Claude Code's own
  transcript files, whose format is private and which Claude Code deletes after its
  clean-up period. Claude Code's transcript is needed only for `--resume`. The one time the
  app reads such a file is to copy a terminal session the user chose to import (F34, S46).
- JSON files are written atomically: write `<name>.tmp`, flush, rename.
- `events.ndjson` is appended, one line per event. On load, a final partial line is
  dropped.
- `// shortcut:` plain JSON files and a linear text search. Move to SQLite with full-text
  search if the chat count passes a few thousand or search becomes slow.

### ChatEvent

The normalised events the renderer understands. `protocol.ts` and `session.ts` convert
CLI messages into these; streaming deltas are forwarded live but only the completed
forms are stored.

| `kind` | Stored | Content |
|---|---|---|
| `user_message` | yes | text, attachment summaries |
| `assistant_text` | yes | message id, markdown text |
| `assistant_text_delta` | no | message id, text chunk |
| `thinking` | yes | text |
| `tool_call` | yes | tool use id, tool name, input |
| `tool_result` | yes | tool use id, content, isError, denied |
| `approval_request` | yes | request id, tool use id, tool name, input, canAlwaysAllow, `questions` when Claude asks (F36) |
| `approval_answer` | yes | request id, decision, reason, answers |
| `mode_changed` | no | the chat's new mode, after "Always allow" on an edit |
| `turn_end` | yes | outcome: `done`, `stopped`, `error`; error text |
| `status` | no | `starting`, `thinking`, `responding`, `waiting_approval`, `idle` |
| `notice` | yes | text shown inline (e.g. session lost, usage limit), optional `AppErrorCode` so the UI can pick its own wording |

## 7. Session state machine (`session.ts`)

```
idle ──send──► starting ──init──► running ──result──► idle
                                   │  ▲
                     can_use_tool  ▼  │ answer
                              waiting_approval
any state ──process exit──► stopped   (next send starts a new process with --resume)
```

- `send` while `running` or `waiting_approval` is rejected in the first release (the
  composer is disabled then).
- Every approval request is kept in a map by request id. An answer for an id that is not
  in the map is ignored. On process exit, app quit or chat close, every open request is
  recorded as denied.
- If the process exits with an error before `init`, the session classifies the cause
  (not installed, auth, session not found, other) from the exit code and stderr and
  emits a `notice`.

## 8. Start-up and shutdown

- Single-instance lock: a second launch focuses the existing window.
- On quit: interrupt running turns, close stdin, wait up to 3 seconds, then kill each
  process tree (`taskkill /PID <pid> /T /F`). No `claude.exe` started by the app may
  outlive it.
- A crash of the renderer must not kill sessions; the reloaded renderer re-opens the
  chat from the store.

## 9. Things the app gets for free from Claude Code

Because it runs the normal CLI with the user's normal config, the user's `CLAUDE.md`
files, skills, plugins, hooks and MCP servers apply inside the app exactly as in the
terminal. The app does nothing to enable or configure them. Note that the user's
session-start hooks add several seconds to the first message of a chat; the UI shows a
"Starting…" status during that time.

## Projects (F19)

`projects.json` in the data folder holds `{ projectId, name, instructions, folderId,
updatedAt }`. Channels: `projects.list`, `projects.save`, `projects.delete`. A chat record
holds `projectId` or null, and `chats.create` takes it.

## Plugins (F20)

Channels `plugins.list`, `plugins.reported`, `plugins.change`, `plugins.add`, `preferences.get`, `preferences.set`. `src/main/claude/inventory.ts`
asks Claude Code and runs the changes; `plugin-cache.json` keeps the last answer so the page
opens at once. A change names an item from that answer and nothing else (S16).

## Scheduled messages (F21)

`schedules.json` in the data folder; `services/schedule-service.ts` looks every 30 seconds
while the app is open. Channels: `schedules.list`, `.save`, `.delete`, `.run`. A run uses
`ChatService.run`, which starts no process ahead and leaves the window's one alone.

## Sections (F32)

`sections.json` in the data folder holds `[{ sectionId, name }]` in the user's order. A chat
record holds `sectionId` or null; an id that is not in the file counts as none, so deleting
a section never has to rewrite every chat before it is done. Channels: `sections.list`,
`sections.save` (new or renamed), `sections.move`, `sections.delete` and
`chats.setSection(chatId, sectionId)`. Main checks the name's length, the limit and that the
name is free. The window reads the sections whenever it reads the chats, and reads both again
when it gets the focus, so a change made in a chat's own window (F29) shows in the main one.

The sidebar identifies its headings by id, not by label: a section may be called "Recents".

## Edit sidebar (F33)

One more preference in `settings.json`: `hiddenPages`, a list of `projects`, `scheduled` and
`plugins` (S17). It names what is hidden, so a page added later is shown.

## Updates (F37)

Channels: `updates.check`, `updates.download` and `updates.install`, none with a payload, and
`updates.progress` to the window. The port is `Updates`; `main/platform/updater.ts` puts
`electron-updater` behind it and is the only file that uses it; `index.ts` only hands it over. It is first touched by a
click, with `autoDownload` and `autoInstallOnAppQuit` off, and keeps which step is allowed
next (S47). Before the installer is started the app ends every process as at quit (S22),
because the installer closes it without waiting. The library's lasting install id is
replaced in what is sent by zeros; it still writes the id to a file in the data folder (S36).

The source is `publish` in `electron-builder.yml`, which puts `app-update.yml` in the
package. A release carries the installer, its `.blockmap` and `latest.yml`; the installer's
name has no spaces, because GitHub renames such files and `latest.yml` would not find it.

## Import of terminal sessions (F34)

Channels: `sessions.list`, `sessions.import(sessionIds)`, `sessions.cancel` and
`chats.chooseFolder(chatId)`; progress goes to the window as an event. The renderer names
sessions by the ids main listed (S46).

| Part | Does |
|---|---|
| `main/claude/`, a session reader | Finds the files, reads titles, turns lines into `ChatEvent`s. The file format is known here and nowhere else (rule 6) |
| `main/services/`, an import service | What may be listed, one import at a time, cancel, the results |
| `main/store/chat-store.ts` | Saves an imported chat: the events first, the index entry last. A failure removes the events, so there is never half a chat |

**Listing** reads only the first and last 256 KB of each file, because the files can be large
(on this PC the biggest was 80 MB and all 163 together 1 GB). **Importing** reads a file line
by line and never holds the whole of it.

A chat record gains three fields, all null for a chat made in the app:

| Field | Holds | Until |
|---|---|---|
| `importedFrom` | The terminal session's id, so it is not offered twice | always |
| `copyOf` | The same id, with the size and time of its file at import: Claude Code must start from it | Claude Code has replied in the app's own session |
| `wantedFolder` | The path the session was held in | a trusted folder is set |

- While `wantedFolder` is set no process may start. `folderId: null` alone means the app's
  workspace (F1), so it cannot stand for "not chosen yet". At import it stays null when the
  path is that of a folder the user already chose and trusted, and `folderId` is that
  folder's. Otherwise the path is only shown and used as the dialog's starting point; the
  folder itself comes from the dialog (S16).
- `copyOf` decides how Claude Code is started, before anything the events say: an imported
  chat has replies in it although its own session does not exist yet.
- Each start from `copyOf` takes a new `sessionId`, saved before the start, so one that was
  cut off cannot block the next.
- If the size or time of the terminal file is no longer the one in `copyOf` when the chat is
  opened or its first message is sent (`services/imported-chat`), the events are read and
  replaced first. At a send the message then fails with `CHAT_CHANGED` and goes back into
  the box (F2), and the window reads the chat again. A file that has gone is
  `SESSION_LOST` (F9). Never during a turn, one look at a time per chat, and a process
  started from the old copy is ended.
- `chats.chooseFolder` only shows the dialog and returns the folder, untrusted if new;
  `chats.setFolder(chatId, folderId)` takes a trusted one (S29).

## Files Claude makes (F41)

On `turn_end`, `ChatService` asks the port `MadeSince` (`attachments/made-files.ts`) for the
documents in the chat's folder written since the message was sent, and `Attachments.keep`
copies each into the chat's attachment folder with its place recorded beside it. A
`made_files` event carries them to the window and into the history. Preview and save go the
way of attachments; `attachments:reveal` shows the recorded place and `attachments:open`
opens it after the checks of S13. In the window, `made_files` of the shown chat also sets
the file panel. No CLI output is read for
this, so a file made by a script is found like one made by the Write tool. Deleting a chat
waits for a copy that is running.

`scripts/fetch-python.mjs` builds `vendor/python` (not committed) from the pinned files of
`scripts/python-runtime.json` (S50); `pnpm package` runs it and electron-builder puts the
folder into `resources/python`. `platform/bundled-python.ts` finds it, in the installed app
or in `vendor/`, and `claude/protocol.ts` adds its path to what every chat is told.

## Anthropic's skills (F40)

Channels `skills.status`, `skills.setUp`, `skills.decline`, `skills.add`.
`src/main/claude/skill-source.ts` owns the commands (03) behind the port `SkillSource`;
`services/skills-service.ts` asks in the Windows dialog, installs and does the daily update
(S48); `store/skills-store.ts` keeps the choice in `skills.json`. `index.ts` calls the
update every hour and the service does it at most once a day. `claude/cli-runner.ts` runs
plain commands for this and the inventory and ends them at quit (S22).

