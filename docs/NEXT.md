# Next set of items

The order is the recommended one. An item that is not yet in
`01-SPEC.md` goes there first; the documents change before the code. Take an item off this
list in the commit that finishes it. Where the work stands is in `docs/HANDOFF.md`.

On 2026-12-26 the owner asked for everything the desktop app has that can be built here, in
the whole app. Sections 1, 6, 7 and 8 hold that list. The owner's yes covers building them; each
still goes into `01-SPEC.md` first, and a new package still needs a yes (`CLAUDE.md`).


## Releases

**This plan is not fixed.** The owner may move features between versions, or hold a finished
version back and add some of the next one to it before releasing. How a version is released
is in `docs/RELEASING.md`.

| Version | Theme | What goes in |
|---|---|---|
| 0.9 | Trial with 2 or 3 people | What 1.0 has, as far as it is ready |
| 1.0 | Safe to hand to others | The list below |
| 1.1 | Daily coding | Changed files, `@file`, usage meter, "Open in editor", file panel, outputs panel, Undo |
| 1.2 | Better chat | The rest of section 1, suggested next message, pin a message, read aloud, charts |
| 1.3 | Organising | "Chats, sidebar, search" and "Menus, keys, window" in section 6 |
| 1.4 | Settings and looks | "Settings and account" in section 6, custom themes |
| 1.5 | Power tools | Files and Changes views, terminal, split view, fork, "Open in", worktrees |
| 2.0 | Big additions | Built-in browser and voice |

### Needed for 1.0

1. Claude's questions with choices can be answered (section 1).
2. Import terminal sessions (section 2).
3. Check for updates (section 7), or nobody on 1.0 hears of 1.1.
4. Faults a new user would meet (section 3): Electron's default keys, dialogs behind the
   app, every window with the same title, sideways scrolling at 200% zoom.
5. A first run on a PC without this setup: no Claude Code, not signed in.
6. A line under the box saying that Claude can make mistakes.
7. An install guide in the README: needs Claude Code, Windows warns about an unsigned file.
8. **Owner to decide:** new users start in Auto mode, so commands can run without a card.
   Manual is the careful default for other people.
9. The release checks in section 4.

## 1. Chat, first

**Do this one before the rest.** Claude's own questions cannot be answered. The app has no
handling for the `AskUserQuestion` tool: by the code it shows as a card of raw JSON and
"Allow once" sends no answer. Observe it with a contract test, then show the choices.


1. **Attached files, what is left.** PDF pages have
   no text selection or search. Slide charts show no category labels. The "+" menu's
   connectors have no switches.
2. **Waiting before and after each message.** Processes are now started ahead (02 §3), so
   the start-up scripts (about 9 s) are waited for only right after opening the app or
   changing folder, or when new chats follow each other faster than that. The closing
   scripts still take 3 to 6 s after each reply. Find which plugins take the time and show
   it, so the user can decide to turn one off. The app must not skip them.
3. **Steering.** A message written ahead waits for the reply to end. Find out whether Claude
   Code takes one in the middle of its work, with a contract test first.
4. **Sub-agents.** Only one row is shown for all their work. Show what they are doing.
5. **What changed.** After a reply that edited files: a list of the files with the lines added
   and removed, opening as diffs. The desktop app's card also has "Undo", which is not in the
   spec.
6. **Task list.** Show Claude's to-do list while it works. Blocked: Claude Code 2.1.358 run
   as the app runs it offered no task or to-do tool on 2026-12-26 (Sonnet, and Haiku with
   `CLAUDE_CODE_ENABLE_TASKS=1`), so there is nothing to observe. Find how the desktop app
   gets one first.
7. **`@file` suggestions** in the box, from the chat's folder.
8. **Usage and context meter.**
9. **"Open in editor"** for a file in a step (path checked in main, S13).
10. **Edit an earlier message**, not only the last. Continuing a session as a copy is proven
    (03 "Terminal sessions"); needs a design.
11. **Export a chat** to markdown.
12. **More than three chats running at once.**
13. **Desktop controls left out, for the owner to decide.** Ctrl+Enter shortcuts on a card,
    "Always allow" as the main button and "Allow and switch to Auto": each makes allowing
    easier than S26 and S27 permit. A written file reads "Wrote"; the desktop says "Created"
    for a new one, which needs a protocol field.

## 2. Agreed features not built yet

1. **Import terminal sessions (F34, S46).** Specified, and the copy test passed. Order of work
   in `06-PLAN.md`, Phase 8b, tasks 5 and 6.

## 3. Known faults and rough edges

- No application menu is set, so Electron's own default keys (reload, zoom) may work in the
  window. Not tried; see what a reload does to a waiting card.

- The usage limit being reached has not been seen with the real Claude Code; it cannot be
  caused on purpose.
- With Accept edits, `node --version` ran without a card. Find out which read-only commands
  Claude Code allows by itself.
- The file and folder dialogs belong to no window, so they can open behind the app.
- Every window is titled "Claude Code App", also a chat's own window.
- At 200% zoom with the sidebar opened again, the main page scrolls sideways.
- Attachments not sent yet are dropped when another chat is opened; the text is kept.
- `channels.test.ts` failed once and `drafts.test.tsx` timed out once on a busy PC. Both pass
  since. If either fails again, find the cause.
- The pool has been timed with the real Claude Code only for chats with no folder.
- The attachments test warns about two items with the same key, because the fake gives every
  file the same id.
- Not looked at: the new card and step rows at 200% zoom; Sections with a maximised window
  or 50 sections.

## 4. Before a release

- `pnpm gate` and the contract tests, once, at the end of the phase.
- `docs/handoff/` note for Phase 8b, and the reviewer's acceptance of the phases since 2.
- Rows for S46 in `SECURITY-CHECK.md` (with F34).
- Build the installer again: the one in `dist/` is older than all of this.
- Push, when the owner says so.
- The first push runs the CI workflow for the first time; fix what fails on GitHub.

## 5. For the owner

- Turn on two-step login on GitHub and protect the `v*` tags.
- Turn on private vulnerability reporting in the GitHub repository's settings.

## 6. The rest of the desktop app

Found by comparing the captures in `docs/reference/screenshots/` (also the new `menus/`)
with the app. Capture a screen again before building it.

### Code work

1. **Panel beside the chat** showing a file with line numbers, with tabs, copy, full width and
   close. A file named in a reply or a step opens there.
2. **Environment and outputs panel**, opened from the header: the folder, Memory, connectors
   needing attention, and the files Claude made in this chat.
3. **Undo** of a turn's file changes, on the changed-files card (1.5). Needs a design: it
   writes to the user's files.
4. **Files and Changes views** of the chat's folder (Ctrl+Shift+F, Ctrl+Shift+D).
5. **Terminal pane** (Ctrl+`). Needs a design and a security review: it runs commands.
6. **Side chat** (Ctrl+;) and **split view**.
7. **Fork a chat**, and "Copy session ID".
8. **"Open in"** for a chat's folder: Explorer, editor, terminal (S13).
9. **Worktrees:** a chat in its own git worktree, with the location and branch prefix settings.
10. **Suggested next message** as grey text in the box, and suggestions above it, if Claude
    Code reports them to the app.
11. **Pin a message** in a chat.
12. **Read aloud** under a reply, with a voice installed in Windows (no network).

### Chats, sidebar, search

1. **Chat and Code switch** at the top of the sidebar, and the code screen's new-session page:
   its greeting, "Pick up in <folder>" and chats that are waiting for an answer.
2. **Group by folder**, "+" on a group to start a chat there, and "Reset to defaults" in the
   list's filter.
3. **Status labels** on chats (working, waiting, done).
4. **Search** with tabs by type, results for projects and scheduled messages, a "⋯" on a row,
   and Tab to write a message from it.
5. **Projects:** search, sort, pin (listed under "Pinned"), "+" on the sidebar row, and search
   and "New project" in the folder menu under the box.
6. **Icons in the chat menu**, and shortcut hints on pointing at New and Search.
7. **A page of files Claude made**, across chats (the local part of "Your library").

### Menus, keys, window

1. **App menu with submenus** as the desktop app's: File (new window, new project, open file,
   open folder, close chat, close window, exit), Edit (undo to select all, find), View
   (sidebar, zoom, full screen, reload), Go (back, forward, previous and next chat, search),
   Window, Help (keyboard shortcuts, changelog, open the logs folder, policy links, about).
2. **Keys:** Ctrl+/ shortcut list, Ctrl+F find in chat with next and previous,
   Ctrl+Shift+K search, Ctrl+Shift+[ and ] previous and next chat, Ctrl+W close chat,
   Ctrl+Shift+W close window, Ctrl+Shift+O open folder, Ctrl+0, + and -, F11.
3. **Changing shortcuts**, also the quick entry one.
4. **The line under the box** saying that Claude can make mistakes.

### Settings and account

1. **Notifications:** scheduled messages finished, choice of sound, flash the taskbar icon.
2. **Wellbeing:** break reminders, quiet hours, and a report of use made from the local chats.
3. **Memory:** see, edit, delete and export what Claude Code remembers; a switch in Settings.
4. **Privacy:** list the files attached to chats and delete them.
5. **Desktop app:** what takes the space, per chat; choose where the app keeps its data.
6. **Code:** pin a folder; a sessions limit per folder.
7. **Account:** a profile picture from a local file; sign in and sign out through
   `claude auth`, never reading the credentials.
8. **Usage:** a refresh button.
9. **Charts and diagrams drawn in a reply.** Needs a new package.

### To look at in the desktop app first

The Scheduled page, a project's page and "New project" form, the Plugins page once loaded, the
code screen's "+", mode and switch beside the model name, the Keyboard shortcuts list, the
account menu's Language submenu, and what pointing at your own message offers.

### Looks

1. **Custom themes:** the user's own colours and background picture, as the desktop app's
   themes allow. Ours are settings and a local picture only, never code: the desktop app's
   themes are mods, which run code that is not sandboxed.

## 7. Updates and built-in browser

The owner asked for both on 2026-12-26. Each breaks a rule as written today (`CLAUDE.md`
rule 5, S2, S36), so those documents change first.

1. **Updates the user chooses.** "Check for updates" in Settings and Help, then download and
   install on a click, from GitHub Releases (`electron-updater`, a new package; our per-user
   installer is a supported kind). Also needs a real version number, a release with the
   installer and `latest.yml`, and the steps in the `release` skill. The installer is not
   signed: the checksum comes from the same release, so whoever gets into the GitHub account
   can send code to every user. A code-signing certificate, or a signed update manifest if
   the electron-builder version we use has it (not checked), closes that.
2. **Built-in browser in the side panel**, for the user: address bar, back, forward, reload,
   "open links in built-in browser". Electron supports it (`WebContentsView`). Web pages are
   untrusted: own sandboxed session, no preload, no Node, every permission refused, no way
   to reach the app. Needs a security design.
3. **Claude using that browser** (read and click). Later, and not proven: it means giving
   Claude Code tools of the app's own, which today needs `--mcp-config`, an argument the app
   may not pass. Find a clean way and ask the owner first.

## 8. Voice

Possible with speech recognition that runs on this PC (for example `sherpa-onnx-node`,
Apache-2.0, with a Whisper model). Not tried. Reading aloud can use the voices installed in
Windows. Never the web page's own speech recognition: it sends audio to a server.

Before building: a new package and a model shipped in the installer (size not measured, check
the model's licence); S5 changes to allow the microphone for the app's own window, only
after a click; audio is never kept or sent anywhere.

1. **Dictation:** a microphone button in the box, a shortcut to start and stop (Ctrl+D), the
   text put in the box for the user to check and send. Choice of microphone in Settings.
2. **Voice mode:** talk, the message is sent, the reply is read aloud, then listen again.
   Saying something never answers a permission card (S23, S26).
3. **Dictate anywhere:** hold a key in another app and the words are typed at the cursor.
   Needs its own design and security review: it types into other programs.

## 9. Ignored: cannot or will not be built

The owner agreed on 2026-12-26 to leave these out.

- **Needs a claude.ai service:** Artifacts and making Docs, Slides, Design, Sheets; Meetings;
  Explore; On-call; Claude Duet; shared and organisation projects and chats; Share; Google
  Drive; Record a skill; Design systems; Research; thumbs up and down; Remote Control; cloud
  sessions; billing, usage credits, plans, devices, two-step sign-in; email and phone
  notifications.
- **Rules of this app:** "bypass permissions"; the Claude logo and fonts.
