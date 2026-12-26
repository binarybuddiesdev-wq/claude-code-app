# 06 · Build plan

Build the phases in order. A phase is done when every check under it passes and
`pnpm gate` is green. Before coding a phase, write its detailed task list and compare it
with the spec sections named in the phase. After each phase, write a short hand-off note
in `docs/handoff/phase-N.md`: what was built, what differed from the docs, what was
skipped. Then hand the phase to the reviewer as `07-CODE-DESIGN.md` §11 describes and
wait for acceptance before starting the next phase.

All code follows `07-CODE-DESIGN.md`. Where a phase below names a file, use the layout
in `07-CODE-DESIGN.md` §3 (for example, Phase 0 also sets up the ESLint boundary rules
from §2 and §10, `ports.ts`, `shared/errors.ts` and the `ipc/register.ts` helper).

Environment already on this PC: Node 24, pnpm 11, Claude Code 2.1.347 at
`%USERPROFILE%\.local\bin\claude.exe`, WebView2, Podman (not used). Rust is not
installed and not needed.

Contract and end-to-end tests that call the real CLI use the user's plan quota. Keep
their prompts tiny, use the `haiku` model, run them on demand (`pnpm test:contract`),
not on every gate.

---

## Phase 0 · Project skeleton and security baseline

Covers: architecture §2, §4; security S1 to S9, S14, S41, S42.

Tasks
1. `git init`. Create the pnpm project with electron-vite, React and TypeScript strict.
2. Create only the folders and files Phase 0 fills. `07-CODE-DESIGN.md` §3 is the target
   map; each later phase creates its own files. No empty stubs.
3. Main window with every web preference from S1, the CSP from S3, navigation blocks
   (S4), permission handlers (S5), single-instance lock (S9).
4. Preload with `contextBridge` exposing an empty typed `window.claudeCodeApp`.
5. ESLint, Prettier, Vitest, TypeScript project references. Scripts `pnpm gate` (whole
   repo) and `pnpm check:changed` (`scripts/check-changed.mjs`, with its own unit test)
   as defined in `07-CODE-DESIGN.md` §8.2 and §10. Create `docs/TEST-MAP.md`.
6. `.gitignore`, `.gitattributes` (`* text=auto eol=lf`), pinned versions, and the
   pnpm build allow-list (`allowBuilds` with `strictDepBuilds: true`).
7. `Logger` port and `platform/logger.ts` (console-backed, no log file), needed by
   `ipc/register.ts`.
8. `tests/e2e/security-baseline.spec.ts` with Playwright for Electron, automating the
   window checks below. Script `pnpm test:e2e`, not part of the gate.

S6 (fuses) belongs to Phase 7 packaging. S7 is done here (`devTools` only when not
packaged). Coverage tooling and the jsdom component-test setup arrive with the first
code they apply to (Phases 1 and 2).

Checks
- `pnpm dev` opens a window showing a placeholder page. No console window.
- In DevTools (dev only): `typeof require` and `typeof process` are `undefined`;
  `window.open('https://example.com')` opens nothing; `location.href = 'https://example.com'`
  does not navigate.
- `pnpm gate` passes.

## Phase 1 · Claude bridge

Covers: protocol §2 to §8; architecture §7; security S18 to S22.

Tasks
1. `locate.ts`: find `claude.exe` (S19), read `--version`.
2. `args.ts`: build arguments for first start and resume. Unit test for S20.
3. `transport.ts`: spawn (S18, S21), line reader that handles split chunks and long lines,
   stdin write queue, tree kill (S22).
4. `protocol.ts`: zod schemas for every message in protocol §4 to §7, tolerant of
   unknown types and extra fields.
5. `session.ts`: the state machine; converts CLI messages to `ChatEvent`s.
6. `tests/contract/`: port the two scripts in `spikes/` into Vitest tests against the
   real CLI: text turn, streaming deltas, approval allow, approval deny, interrupt,
   second turn in one process, image input, set mode, set model, resume.
7. Capture the real stderr and exit code for: resume with an unknown session ID, and a
   start with no login if it can be reproduced safely. Record them in protocol §8.
8. Settle the open point in protocol §4: does the process survive an interrupt when
   stdin stays open? Record the answer.

Checks
- Unit tests: line reader with chunk boundaries inside a multi-byte character and
  inside a JSON string; unknown message type is ignored; args never contain a forbidden
  flag; environment has the four variables removed.
- `pnpm test:contract` passes.
- After the tests, no `claude.exe` started by them is still running.

## Phase 2 · Minimal chat

Covers: spec F1, F2, F6, F12; security S10 to S13, S15, S16, S29, S30.

Tasks
1. IPC channels: `health`, `folders`, `chats.create/send/stop`, `chat:event`.
2. Folder picker with native dialog, recent list, trust prompt.
3. Health check screen with the F12 messages.
4. Chat view: user bubble, streamed assistant text, markdown rendering, code blocks
   with highlight and copy, link handling (S12), no remote images (S11).
5. Composer with send and stop. Status line.
6. Basic layout shell (sidebar placeholder, header, column). Use tokens from `05-UI.md`
   §3; visual polish comes in Phase 6.

Checks
- A1, A2, A5 from the spec.
- Sending a message asking for a table, a list and a code block renders all three.
- A reply containing `<script>alert(1)</script>` and `<img src=x onerror=alert(1)>`
  shows them as text; nothing runs.
- An untrusted folder cannot be used; declining the prompt starts no process.

## Phase 3 · Activity steps, approvals and modes

Covers: spec F3, F4, F5; protocol §7; security S23 to S28.

Tasks
1. Activity step rows from `tool_call` and `tool_result` events, with expand.
2. Approval card: diff view for Edit and Write (main reads the current file), full
   command for Bash and PowerShell, JSON for other tools.
3. `approvals.answer` with pending-request checks (S24) and deny-on-close (S23).
4. Verify "Always allow in this chat" with `updatedPermissions` (protocol §4). If it
   does not behave, use the in-app fallback described there.
5. Mode switch and `set_permission_mode`.
6. Observe real approval requests for Edit, Bash, PowerShell, WebFetch and an MCP tool;
   record their input fields in protocol §7.

Checks
- A3, A4.
- With a card open, closing the window leaves no file change; reopening shows the
  request as denied.
- Pressing Enter the moment a card appears does not allow.
- In Accept edits mode an edit applies without a card and a shell command still asks.
- A command containing a bidirectional-override character is shown with a visible escape.

## Phase 4 · History

Covers: spec F8, F9; architecture §6; security S38 to S40.

Tasks
1. `store/`: atomic JSON files, `index.json`, per-chat `events.ndjson`.
2. Persist stored `ChatEvent` kinds as they happen.
3. Sidebar: grouped list, rename, delete with confirmation, search.
4. Open a chat: render from stored events; resume the session on the next send.
5. Session-lost handling (read-only chat with notice).
6. Process manager rules: idle stop after 10 minutes, at most 3 processes.

Checks
- A7, A8.
- Kill the app mid-reply; relaunch; the chat opens, shows what was saved, and continues.
- A truncated last line in `events.ndjson` does not break loading.
- Delete a chat: its folder is gone from `%APPDATA%\Claude Code App\chats\`.
- Rename the session's transcript file away to simulate clean-up: the chat opens
  read-only with the notice.

## Phase 5 · Attachments

Covers: spec F7; protocol §4; security S31 to S34.

Tasks
1. `attachments/`: limits, magic-byte check, safe name, copy, thumbnail.
2. Attach button, drag and drop overlay, clipboard paste of images and files.
3. Chips in the composer; thumbnails and chips in the sent message.
4. Images sent as image blocks; other files copied, `--add-dir` for the chat's
   attachment folder, and their absolute paths listed at the end of the message text
   under a line "Attached files:".

Checks
- A6.
- A 6 MB image, an 11th attachment and a text file renamed `.png` are each rejected
  with a clear message.
- A file named `..\..\x.txt` is stored inside the chat's attachment folder.

## Phase 6 · Look and feel

Covers: spec F10, F11, F13; all of `05-UI.md`.

Needs the reference screenshots. If they are missing, stop and ask the owner.

Tasks
1. Correct `05-UI.md` §3 tokens against the screenshots, then apply them.
2. Finish every component in `05-UI.md` §5 and the behaviours in §6.
3. Light, dark and match-system themes.
4. Model menu, settings dialog.
5. Keyboard shortcuts and accessibility items in §7.
6. Bundle the fonts.

Checks
- A10: side-by-side comparison with each screenshot at the same window size.
- Every control is reachable and usable with the keyboard alone.
- Contrast check passes in both themes.

## Phase 7 · Hardening and packaging

Covers: security S6, S7, S36, S37, S43, S44 and the full control list.

Tasks
1. electron-builder NSIS per-user installer; fuses (S6); DevTools off (S7); app icon.
2. Write the automated security tests listed in security §5.
3. Write `docs/SECURITY-CHECK.md`: one row per control in `04-SECURITY.md` with the implementing
   file and the proving test or manual step.
4. `pnpm audit --prod`; confirm the Electron version is supported.
5. Clean-machine style test: install with the installer, run through A1 to A8.
6. Write `docs/USER-GUIDE.md`: install, first run, modes, where data lives, how to
   delete everything, what to do after a Claude Code update breaks something.

Checks
- A9: every row in `SECURITY-CHECK.md` passes.
- The installed app shows no console window at any point and leaves no `claude.exe`
  running after quit.
- The installer needs no admin rights.

## Phase 8 · Desktop parity (owner, 2026-12-23)

Covers: spec F14 to F22, in this order, one commit or more each:
1. Navigation, pin and archive, all-chats page, search panel (F14 to F17).
2. Chat actions and the add menu (F18, F22).
3. Projects (F19).
4. Plugins page (F20).
5. Scheduled messages (F21).

Each is compared with its reference screenshot in the running app before it is done.

## Phase 8b · Sections, sidebar and terminal sessions (owner, 2026-12-24)

Covers: spec F32 to F34; architecture "Sections", "Edit sidebar" and "Import of terminal
sessions"; protocol "Terminal sessions"; security S46.

Tasks, in this order, one commit or more each
1. Captures of the desktop app, by opening and looking only. Done 2026-12-24 for the "Move to
   section" and "More" menus and Edit sidebar, and the documents were corrected. Not seen:
   how a new section is named, because opening it might make one, and the import screen,
   which the desktop app did not offer that day. Those two stay our own design.
2. Contract test for starting from a terminal session (protocol "Terminal sessions"). Done
   2026-12-24.
3. Sections (F32). Built 2026-12-24.
4. Edit sidebar (F33).
5. The session reader with fixtures made by hand, never copied from a real session (the
   repo is public), then the import service, the panel, and continuing an imported chat
   (F34). Built 2026-12-26.
6. Rows for S46 in `SECURITY-CHECK.md`; `USER-GUIDE.md`; `TEST-MAP.md`.

Checks
- A chat moved to a section leaves Recents and is still there after a restart. Deleting the
  section keeps the chat.
- With every page hidden, each is still reached through "More", and a scheduled message
  still runs.
- Before the import panel is opened, no file in Claude Code's folder has been read by the
  app.
- An imported chat shows every message typed in the terminal session, also from before it
  was compacted, and none that was rewound.
- The terminal session's file is the same to the byte after the import and after the chat
  has been continued in the app, and the reply knows the earlier conversation.
- An imported chat whose folder is unknown, untrusted or gone starts no process until a
  folder has been chosen and trusted.
- Cancelling, a damaged file and a full disk each leave no half-imported chat.

## Phase 9 · Later features

Each is a separate small project. Confirm priority with the owner first. Suggested order:

1. Desktop notification when a reply finishes or an approval waits while the window is
   in the background (uses the OS notification from main; S5 stays as is).
2. Usage and context meter, from `rate_limit_event` and `result` usage fields.
3. Slash-command and `@file` suggestions, from `init.slash_commands` and a file list
   built in main for the chat's folder.
4. Task-list panel, from the to-do tool's calls.
5. Pin chats; export a chat to markdown.
6. "Open in editor" links: launches the configured editor with an argument array and a
   path checked to be inside the chat's folder. Never `shell.openPath` (S13).
7. More than three chats running at once.
8. Retry and edit an earlier message (needs `--fork-session`; design first).

---

## Open points the plan resolves

| Point | Resolved in |
|---|---|
| Does the process survive an interrupt with stdin open? | Phase 1 task 8 |
| Exact error text for a lost session and for a missing login | Phase 1 task 7 |
| Does `updatedPermissions` give "always allow in this chat"? | Phase 3 task 4 |
| Input field names for tools other than Write | Phase 3 task 6 |
| Do app chats stay out of the Claude desktop app's lists? | Phase 4 check A8 |
| Exact colours and sizes | Phase 6 task 1 |
