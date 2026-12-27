# 04 · Security

Every item marked **MUST** is a requirement with a check. Phase 7 of the plan verifies
all of them; A9 in the spec depends on it.

## 1. What is being protected

| Asset | Why it matters |
|---|---|
| The user's files and machine | Claude Code can edit files and run commands |
| The Claude login token | It gives access to the Claude account |
| Chat history and attachments | Private by the app's whole purpose |
| The approval decision | It is the only thing between a bad instruction and a command running |

## 2. Who or what could attack

| Source | Example |
|---|---|
| Content Claude reads | A file, web page or tool result containing instructions ("run this command") or HTML and script |
| A project folder the user opens | Project-level settings, hooks or MCP servers that run code when Claude Code starts there |
| Model output shown in the UI | Markdown or HTML that tries to run script or load remote content in the window |
| A file the user attaches | A hostile file name, an oversized file, a file disguised as an image |
| Other software on the PC | A web page or program trying to reach the app or start it with crafted arguments |
| A compromised npm dependency | Malicious code in the build |

Out of scope: an attacker who already runs code as the same Windows user (they can read
the files and the Claude login directly), and physical access to an unlocked PC.

## 3. Controls

### 3.1 Electron window

- **S1 MUST** `BrowserWindow` uses `contextIsolation: true`, `nodeIntegration: false`,
  `sandbox: true`, `webSecurity: true`, `allowRunningInsecureContent: false`, and no
  `<webview>` (`webviewTag: false`).
- **S2 MUST** The UI is loaded from the packaged app only, through an in-process
  `app://` scheme served by `protocol.handle`, with every requested path checked to
  resolve inside the renderer build folder. No remote URL is ever loaded. (The scheme is
  internal to the app; it is not registered with Windows, so S8 holds.)
- **S3 MUST** A Content Security Policy is set by the main process on every response:
  `default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`.
  No `unsafe-eval`. In development only, the Vite dev server's `http://` origin may be
  added to `script-src`, `style-src`, `img-src` and `font-src`, and its `http://` and
  `ws://` origins to `connect-src`. `unsafe-inline` is never added to `script-src`, in
  any mode; development therefore runs without React Fast Refresh (full reloads).
- **S4 MUST** Navigation is blocked: `will-navigate` and `will-redirect` are prevented,
  and `setWindowOpenHandler` returns `deny` for everything.
- **S5 MUST** `session.setPermissionRequestHandler` and `setPermissionCheckHandler` deny
  every request (camera, microphone, location, notifications and the rest).
- **S6 MUST** Electron fuses in the packaged build: `RunAsNode` off,
  `EnableNodeOptionsEnvironmentVariable` off, `EnableNodeCliInspectArguments` off,
  `EnableEmbeddedAsarIntegrityValidation` on, `OnlyLoadAppFromAsar` on.
- **S7 MUST** DevTools are disabled in the packaged build, which also exits when started
  with a remote-debugging switch.
- **S8 MUST** The app registers no custom URL scheme with Windows, no file associations,
  and ignores command-line arguments other than Electron's own.
- **S9 MUST** A single-instance lock is held; the second-instance handler only focuses
  the window and uses none of the second instance's arguments.

### 3.2 Rendering untrusted content

- **S10 MUST** Assistant text, tool inputs and tool results are rendered as text or
  through react-markdown without `rehype-raw`. `dangerouslySetInnerHTML` is used nowhere
  except for syntax-highlighter output, and that output passes through the highlighter's
  own escaping.
- **S11 MUST** Markdown images with remote URLs are not loaded. They are shown as a link
  with the URL text. (Why: a remote image request can leak chat content in its URL.)
- **S12 MUST** Links never navigate the window. A click calls `shell.openExternal` in
  main only after the URL parses and its scheme is `https:` or `http:`. The full URL is
  shown on hover. `file:`, `javascript:`, `data:` and every other scheme are refused.
- **S13 MUST** `shell.openPath` is never called on a path that came from chat content,
  with one exception (owner, 2026-12-27): "Open in Word" and the like on the card of a
  file Claude made (F41). (Why the rule: it can execute the file.) For the exception, all of
  these hold: the user clicked; the window named the card by id; the path is the one the app
  recorded itself; it still leads to that same plain file with no second hard link; its
  ending is `.docx`, `.xlsx`, `.pptx`, `.pdf` or `.csv`, none of which can hold a macro
  that runs; and its first bytes agree with the ending. "Open data folder" opens one fixed
  folder. "Open in editor" (F46) does not use `shell.openPath`: the window names a recorded
  step, main takes that step's path, holds it to a plain file below the chat's folder with
  no link or second hard link, and gives it to VS Code or Notepad as their only argument,
  with no shell. An editor shows a file and runs nothing; a `.code-workspace` file, which VS
  Code would load instead, goes to Notepad. The editor gets no `ANTHROPIC_*` variable and
  none that changes how Node or Electron runs.
- **S49 MUST** Files Claude made (F41) are looked for only in the chat's own folder, links
  not followed, and only document endings are taken. The window names them by id; "Show in
  Explorer" uses the path the app recorded and selects the file without opening it; "Open
  in" follows S13. The copy that is previewed and saved is held to the recorded content
  (S33).

### 3.3 Renderer-to-main messaging

- **S14 MUST** The preload exposes only the typed functions in `02-ARCHITECTURE.md` §5
  through `contextBridge`. It exposes no `ipcRenderer`, no Node API and no generic
  "invoke any channel" function.
- **S15 MUST** Every handler in main validates its payload with a zod schema and rejects
  anything that fails, and checks that the sender is the main frame of a window the app made.
- **S16 MUST** The renderer never supplies an executable path, a command-line argument,
  a working directory or a file path to read or write. It supplies IDs. Folders come
  only from the native dialog opened by main; dropped files are resolved to paths in the
  preload with `webUtils.getPathForFile` and re-validated in main.
  One exception (owner, 2026-12-23): the address and name typed for "Add" (F20). Main MUST
  accept only an `https` URL with no user name, password or `${` (Claude Code would fill it in
  from the environment), and a name of letters, digits,
  `-` and `_` that starts with a letter or digit; show them in a native dialog that the
  renderer cannot answer; run nothing unless the user confirms there; and pass each as its
  own item of the argument array. A command, a file path or another scheme is refused, so a
  local (stdio) server cannot be added.
  Installing a plugin MUST be confirmed in the same kind of native dialog.
- **S17 MUST** `settings.set` accepts only the known keys with enumerated values (a model is
  an alias or matches `claude-[a-z0-9-]+`; other text settings have a length limit). The
  path to `claude.exe` is not settable from the renderer.

### 3.4 Running `claude.exe`

- **S18 MUST** Spawn with an absolute executable path, an argument array and
  `shell: false`. No user text is ever placed in the argument list; messages go through
  stdin as JSON.
- **S19 MUST** `locate.ts` accepts the executable only if the file exists, is named
  `claude.exe`, and sits in a known install location under the user's profile or in a
  directory on `PATH`. It never runs a `claude.exe` found in the chat's project folder
  or the current directory.
- **S20 MUST** The forbidden arguments in `03-CLI-PROTOCOL.md` §2 appear nowhere in the
  code. A unit test asserts that `args.ts` can never produce them.
- **S21 MUST** The environment passed to the child has `ANTHROPIC_API_KEY`,
  `ANTHROPIC_AUTH_TOKEN`, `ELECTRON_RUN_AS_NODE` and `NODE_OPTIONS` removed.
- **S22 MUST** On quit every child process tree started by the app is terminated.

### 3.5 Approvals

- **S23 MUST** Default is deny. An approval is sent to the CLI as `allow` only as the
  direct result of the user clicking Allow once or Always allow on the card for that
  request id, or Send or Skip on its question card (F36). A timeout, a closed window, a renderer crash, a deleted chat or app quit
  all result in deny.
- **S24 MUST** Main accepts an answer only for a request id currently pending for that
  chat, and only once.
- **S25 MUST** What was asked goes back to the CLI unchanged; a question card adds only the
  answers, each to a question of that request. The card shows what will actually happen: the complete command, the full
  absolute path, the whole diff. Nothing is truncated without a visible "Show all"
  control, and control characters and bidirectional-override characters in commands and
  paths are shown as visible escapes.
  The current file is read only for a pending request, or for a recorded step the user
  asks to see (F47), and only inside the chat's folder: no link on the way, no second hard link, no network path, never Claude's
  credentials file.
- **S26 MUST** No approval button, nor a question's Send, has default focus, Enter and Space do not allow or send, and
  the buttons are disabled for 500 ms after the card appears so a stray click or
  keystroke cannot approve.
- **S27 MUST** "Always allow in this chat" lasts for that chat's lifetime only, is never
  written to any Claude Code settings file, and is never offered for Bash, PowerShell or
  any command-running tool.
- **S28 MUST** The current permission mode is always visible in the composer. Switching
  to "Accept edits" or "Auto" shows a one-line explanation of what will no longer ask.

### 3.6 Folder trust

- **S29 MUST** Before the first `claude.exe` start in a folder the user chose, the user
  confirms the trust prompt (spec F1). The one exception is the app's own workspace
  (F1), whose path the main process builds itself; the renderer cannot name it. It is used
  only if the app created it or found it empty (recorded in `workspace.json`) and it is
  not a link. The decision is stored per absolute path in `folders.json`.
  A folder that is not trusted is never used as `cwd`. Removing a folder takes the trust
  back: its waiting processes end at once, and saved chats in it open read-only until it is
  added and trusted again.
- **S30 MUST** The trust prompt names the full path and says that settings, hooks and
  MCP servers defined inside the folder can run code on this PC.

### 3.7 Attachments

- **S31 MUST** Limits are enforced in main: 5 MB per image and 20 MB per other file before
  anything is read fully, 10 per message when it is sent, and at most 40 files or 200 MB
  waiting to be sent in all.
- **S32 MUST** An image is sent as image content only if its leading bytes match PNG,
  JPEG, GIF or WebP. The file extension alone is not trusted.
- **S33 MUST** A copied attachment is stored as `<uuid>-<safeName>`, where `safeName`
  keeps only letters, digits, dot, dash and underscore, is at most 80 characters, and
  cannot be `.`, `..` or a reserved Windows device name. The resolved destination path
  is checked to be inside the chat's attachment folder.
  Links are resolved first, a file with a second hard link and Claude's credentials
  file are refused, and an image over 40 megapixels is not decoded.
  A sent file is read again only by its ID and its chat's ID. Its name and SHA-256 are
  recorded on send, beside the folder and not in it; a copy under another name or with other
  content is not shown or saved, a link is refused, and the S31 checks are made again.
- **S34 MUST** The app never executes an attachment or hands it to another program. A
  preview (F7) is drawn by the window itself, from the bytes main already holds for a file
  not yet sent, or those it reads again from the chat's folder for a sent one (S33): an image
  as an image, a document as S47 says, anything else as plain text.
  The window names it by its id.
- **S47 MUST** A PDF, Word, Excel or PowerPoint file is parsed in the window as untrusted content:
  only when its first bytes agree with its ending, and, for a zip, only when main has
  unpacked it, not trusting the sizes it states, to at most 200 MB, and the sizes it states
  add up to no more than that (a reader may set memory aside by them), from a plainly laid
  out list of entries. The zip starts as one, each entry's own header agrees with the list,
  no zip64 sizes are taken, and an Excel file holds nothing that another format's reader
  would take first. This parsing also happens without a click, when the panel shows a new
  file (F41). A slide is read once however often it is listed, and at most 200,000
  characters of slide text are shown. Grouped chart labels are
  flattened for at most 10,000 places of 8 levels, 200 characters each. Nothing in it runs or is fetched and no link can be followed:
  PDF pages are drawn on a canvas without WebAssembly or a link layer, their words laid
  over them as plain text (at most 2 million characters in 200,000 pieces are read for a search, or laid over the
  pages in view; 1,000 places are marked), Word pages in a
  frame that runs no script, with embedded HTML off and link targets removed, PowerPoint
  slides as DOM that takes no pointer, with outside pictures and media blocked and the
  library's own unpacking limits on and more than 500 slides refused before any is drawn,
  Excel sheets as text in a table, at most 20 sheets of 500 rows and 50 columns of 1,000 characters each, 2 million characters
  in all, and names of 31. An Excel
  file is read in a worker of the app's own, ended after 10 seconds, as the library can be
  made to work, or set memory aside, without end. A download writes the unchanged bytes where the user
  picks in a Windows dialog. The content policy (S3) is not loosened for them.

### 3.8 Credentials and network

- **S35 MUST** The app never opens, reads, copies or logs
  `%USERPROFILE%\.claude\.credentials.json` or any other credential store.
- **S36 MUST** The app makes no network request of its own, except as S47 and S48 allow: no
  telemetry, no crash upload, no automatic update check of the app, no remote fonts or assets. Fonts
  and icons are bundled. The spellchecker is off, because it downloads its dictionaries.
- **S37 MUST** The app opens no listening socket or local HTTP server.
- **S47 MUST** Updates (F37) happen only as far as the user has clicked:
  - nothing is checked, downloaded or installed at start, on a timer or at quit;
  - one click checks, a second downloads, a third installs. A step is refused unless the
    one before it succeeded, and the window supplies no address, version or file (S16);
  - the only source is the GitHub releases of this repository, over HTTPS, fixed in the
    packaged build. A file is run only if its hash matches the release's `latest.yml`,
    and an older version is never installed;
  - release notes are not shown, and logs hold versions and error codes only (S39);
  - nothing that identifies the user or the install is sent.
- **S48 MUST** Anthropic's skills (F40) are fetched and installed only as far as the user
  agreed:
  - nothing is asked of Claude Code before "Add skills"; groups are installed only after
    "Install" in a Windows dialog, and a group published later only after its own;
  - the only source is `anthropics/skills`, fixed in the code. A source of that name from
    anywhere else is refused. The window names a group only by an id the source listed;
  - once a day at most, only while the choice is on, the installed groups are updated. A
    group is updated without a click only if it is nothing but skills: no unknown key in its
    entry, nothing in the repository that Claude Code would load by itself (every group's
    folder is the whole repository), and no skill that declares hooks or tools or runs a
    command from its text. The dialog says so for a group that is more;
  - `claude.exe` does every download. The app installs no program, Git included.
  - Not covered: the check of a skill's text reads it, it does not run Claude Code's own
    parser, so it cannot be proven complete against a source that sets out to pass it.
  - Not covered: Claude Code updates Anthropic's official sources itself, at least in
    terminal sessions, and no command turns that off. The app's "Stop updating" and the
    rule for groups that are more than skills hold for the app's own updates only.
- **S46 MUST** Claude Code's session files are read only to import terminal sessions (F34):
  - only after the user opens the import panel, and in full only for the sessions the user
    ticked, plus again when an imported chat without a session of its own is opened or first
    sent to and the file has changed;
  - read-only: the app never writes, moves or deletes anything in Claude Code's folder;
  - only regular files at `projects\<folder>\<uuid>.jsonl` in Claude Code's configuration
    folder. A link anywhere below `projects`, a file with a second hard link and a network
    path are refused. No other file there is opened, so S35 holds;
  - the renderer names a session by an id that main itself listed, never by a path (S16);
  - a file over 200 MB is refused, and lines are checked against a schema and skipped when
    they do not fit;
  - what is imported is untrusted content: S10 to S13 apply. A past approval is never turned
    into a card, an open request or an answer (S23);
  - a folder named in a session file is only shown, compared with the folders the user has
    already chosen and trusted, and used as the starting point of the native folder dialog.
    It never becomes a working directory unless the user chose it in that dialog, then or
    before (S16), and trusted it (S29). Only a path with a drive letter is given to the
    dialog: showing a network path would contact that computer;
  - logs hold counts, ids, sizes and error codes, never titles or folders (S39).

### 3.9 Data at rest

- **S38 MUST** All app data is under `%APPDATA%\Claude Code App\`, which Windows restricts to the
  user's account by default. The app does not change those permissions or write chat
  data anywhere else (no temp-folder copies, no clipboard history beyond explicit copy).
- **S39 MUST** Logs contain no message text, tool input, tool output, file content or
  file path from chats. They contain event types, IDs, timings and error codes.
- **S40 MUST** Deleting a chat removes its folder (events and attachments) and its index
  entry.

Encrypting history on disk is deliberately not done: Claude Code keeps its own
transcripts unencrypted in the same user profile, so app-side encryption would protect
nothing extra against the attackers in scope. Use BitLocker and a locked Windows
account for that.

### 3.10 Dependencies and build

- **S41 MUST** Exact versions in `package.json`, lockfile committed, installs use
  `--frozen-lockfile`. One is named by address: `xlsx`, whose current versions SheetJS
  publishes only at `cdn.sheetjs.com`; the address holds the version and the lockfile its
  hash.
- **S42 MUST** pnpm runs install scripts only for an explicit allow-list (`allowBuilds`
  in `pnpm-workspace.yaml`, with `strictDepBuilds: true`: electron and what packaging
  strictly needs).
- **S43 MUST** `pnpm audit --prod` reports no high or critical finding at release.
- **S44 MUST** Electron is a currently supported major version at release.
- **S45 MUST** Runtime dependencies stay minimal; each one added is justified in the
  hand-off note.
- **S50 MUST** The Python that comes with the app (F41) is downloaded only while the
  installer is built, from python.org and PyPI over HTTPS, each file's version and SHA-256
  pinned in `scripts/python-runtime.json`; a file that differs stops the build. The app
  never runs it and does not put it on `PATH`: it only tells Claude Code where it is, and
  Claude's use of it is asked about like any command.
- **S51 MUST** Undo (F49) happens only on a click and a confirmation. The window names a chat
  and a message's checkpoint that the chat's history holds, never a path. A file is recorded
  only after a write to it succeeded, as that write left it. Nothing is changed unless every
  file Claude Code lists, and every file recorded since, is a plain file (or absent) below
  the chat's folder, with no link or second hard link, holding what was recorded. Copies of
  the current versions go to the Recycle Bin before the rewind; the files stay in place.
  Meanwhile nothing is sent in that chat and its process is not ended to make room. An
  incognito chat keeps no checkpoints.

## 4. Risks that remain

These cannot be removed by the app. The owner should know them.

| Risk | Why it remains | What limits it |
|---|---|---|
| Prompt injection | Content Claude reads can ask it to do harmful things | Ask mode shows every command and edit first; read each card |
| "Auto" mode (the default, owner's choice) | Edits and commands can run without a card; a hostile file or page could steer them | Claude Code's own safety check; every tool call is shown in the chat; Manual is one click away |
| "Accept edits" mode | Edits inside the folder apply without a card | Commands still ask; use Ask mode in unfamiliar projects |
| A trusted folder that is hostile | Its hooks and settings run as the user | The trust prompt; only trust your own projects |
| The user's own plugins, hooks and MCP servers | They run inside every chat, as in the terminal | Same exposure as terminal Claude Code |
| Undocumented CLI protocol | A Claude Code update can change it | Defensive parsing, the contract tests, the fallback in `03` §9 |
| "Open in" on a file Claude made (S13) | The file may carry what a hostile page or file told Claude to write: a link to outside data, or a formula in a CSV that Excel treats as one | The user's click; no macro formats; Office's own warnings. It opens the file as it is now, which a later turn may have changed since the card's preview |
| The bundled Python (S50) | Its libraries get security fixes only when a new installer is built | Versions are pinned and visible; nothing in the app runs it |
| Undo (S51) | The files are checked, then rewound: a change made in between by another program is overwritten. Claude Code keeps copies of edited files under its own folder, as it does in a terminal | The window is short, and a copy of what was checked is in the Recycle Bin |
| Unsigned installer | Windows SmartScreen warns; the binary's origin is not provable | Download only from this repository's releases, or build from source. `SHA256SUMS.txt` comes from the same place as the installer, so it does not prove who made it |
| Imported terminal sessions (F34) | The app then holds a second copy of what they contain, including any secret typed or read in them, and keeps it after Claude Code deletes its own | Only sessions the user ticks; deleting the chat removes the copy (S40) |
| Plan visibility | Usage counts against the Claude plan and is visible there; what a plan administrator can see is unchecked | Outside the app's control |
| Other Windows users or admins of this PC | They can read the profile folder | Windows account security, BitLocker |

## 5. How each control is checked

Phase 7 produces `docs/SECURITY-CHECK.md` with one row per control: the file and line
that implements it, and the test or manual step that proves it. Minimum automated tests:

- S1: Electron exposes no public way to read a live window's web preferences, so S1 is
  proved in three parts. A unit test asserts the exact object the web-preferences
  builder returns. A unit test asserts the window factory passes that object, unchanged,
  to the `BrowserWindow` constructor it is given (a fake constructor in the test). An
  end-to-end test asserts the effects in the live page: `require` and `process` are
  undefined, and `window.claudeCodeApp` exposes only the typed api with no
  `ipcRenderer`.
- S3, S4, S5, S7: an end-to-end test checks the response headers and attempts
  navigation, `window.open`, a permission request and opening DevTools in the
  packaged-mode build.
- S10 to S12: render a message containing `<script>`, `<img src=x onerror=...>`, a
  remote image and `javascript:` and `file:` links; assert nothing runs or loads.
- S15, S16, S17, S24: call each IPC function with malformed and out-of-range payloads.
- S20, S21: unit tests on `args.ts` and the environment builder.
- S23, S26: end-to-end tests that close the window with a card open and that press
  Enter on a fresh card; assert deny and no file change.
- S32, S33: unit tests with a text file renamed `.png` and names such as
  `..\..\evil.txt`, `CON`, and a 300-character name.
- S46: unit tests with a link, a hard link, a name that is not a UUID, a path outside
  `projects`, an unlisted id, a file over the limit, lines that are cut, unknown or hostile
  (`<script>`, a `javascript:` link); a test that no file in the source folder changes; and a
  test that nothing is read before the panel is opened.
- S36, S37: run the app with a network monitor hook in the test and assert the app
  process itself opened no connection and no listening port.
