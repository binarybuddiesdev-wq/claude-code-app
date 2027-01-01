# 01 · Product spec

## 1. Purpose

Give one person a private desktop chat interface for Claude Code on their own Windows PC.
The owner wants the history of their coding chats kept only on their own PC, not in the
chat history saved to the Claude account.

## 2. Goals

- G1. A standalone Windows app with its own window, taskbar icon and Start menu entry.
- G2. The chat interface looks and behaves like the chat interface of the Claude desktop
  app (layout, spacing, colours, interactions). See `05-UI.md`.
- G3. It runs the Claude Code that is already installed, with the login that is already
  saved. No API key, no extra paid service, no terminal window.
- G4. The user picks any project folder per chat and Claude works in that folder.
- G5. The user approves or denies file edits and commands, as in Claude Code.
- G6. The user can attach files and images to a message.
- G7. Chat history is kept by the app, on this PC, separate from terminal Claude Code
  sessions, and survives Claude Code's own transcript clean-up. The user can copy
  terminal sessions into it (F34); the two stay separate afterwards.
- G8. No security holes introduced by the app: see `04-SECURITY.md`.

## 3. Non-goals

The app does not include: Cowork; claude.ai Projects (the app has its own local ones,
F19); Artifacts, Meetings, Explore or sharing; feedback buttons; integration
settings screens; voice input; writing styles; memory screens; account,
login or billing screens; sync between devices; updates that install themselves (F37
installs on a click); macOS or Linux builds;
multiple user profiles; a mobile or web version.

## 4. Anti-goals

The app has failed, even if it works, when any of these is true:

- It stores or transmits the user's Claude login token.
- It lets Claude edit a file or run a command that needed approval without the user
  clicking Allow. (In Auto mode, which the user can see and change, Claude Code itself
  decides what needs approval.)
- It sends any chat content anywhere except to `claude.exe` on the same machine.
- It needs a terminal to be open, or flashes a console window.
- It uses the Claude or Anthropic logo or Anthropic's proprietary fonts, or presents
  itself as an Anthropic product. (The name "Claude Code App" is the owner's choice for
  a personal tool and appears as plain text only.)

## 5. Constraints

- Windows 11, x64. Per-user install, no administrator rights.
- Claude Code must already be installed and logged in. The app detects when it is not
  and tells the user what to do (see F12).
- Tested against Claude Code 2.1.347. Claude Code updates itself, so the app must tolerate
  unknown message types (see `03-CLI-PROTOCOL.md`).
- Usage counts against the user's existing plan limits.

## 6. Users

One user: the owner of the PC. No sign-in, no roles.

## 7. Features in the first release

Each feature has an ID used by the plan and the checks.

### F1 · Folder choice
- A new chat needs no folder: the user can type and send straight away. It then runs in
  the app's workspace, `Documents\Claude Code App`, which the app creates when first
  needed. All chats without a chosen folder share it.
- For work on a project, the user can choose a folder before the first message, with the
  native Windows folder dialog or from a list of recent folders (most recent first, up to
  10), and can go back to "No folder".
- The first time a chosen folder is used, the app asks "Do you trust this folder?" and
  explains that project settings and hooks inside it can run code. Declining leaves the
  folder unused. (Why: `claude -p` skips Claude Code's own trust dialog.) The workspace
  is not asked about: the app made it for itself.
- A chosen folder is shown in the chat header. The folder cannot be changed after the
  first message of a chat. An imported chat (F34) can be given one once, to continue it.

### F2 · Streaming chat
- The user types a message and sends it with Enter. Shift+Enter inserts a new line.
- The reply appears as it is generated.
- Replies render markdown: headings, lists, tables, links, inline code, fenced code blocks
  with syntax highlighting and a copy button. Raw HTML in a reply is shown as text.
- Each answer has a copy button under its last message, not under those between steps.
- While a reply is in progress the send button becomes a stop button (F6).
- Each chat, and the new-chat screen, keeps its own unsent text while the app is open.
  Files waiting to be sent stay with it too, ten at most in one message (files given back
  after a stop can make more, and some must be removed first); an incognito box keeps
  neither once it is left.
  It is not written to disk. Unsent text of an incognito chat (F31) goes when it is left.
- A message that could not be sent goes back into its chat's box, before anything typed
  since. Its attachments go back too if the chat is still shown.

### F3 · Activity steps
- Each tool call appears in the reply as a one-line collapsed row in plain words:
  what Claude does ("Reading", then "Read") and to what: the file name for Read, Edit and
  Write; for a command Claude's own description of it, or else the command without its
  leading change of folder; the pattern for Grep and Glob. An edit also shows how many
  lines it adds and removes; a written file shows how many lines it has.
- Clicking a row expands it: an edit as a diff, a written file as a diff of its lines, a command
  with its output, anything else as its full input and result.
- Once Claude has moved on from a run of two or more steps, the run folds into one row,
  such as "Ran 2 commands, edited greet.ts", with the lines changed and the number that failed.
  Clicking it shows the steps. Verbose (F26) folds nothing.
- An answered request for approval leaves no line of its own when its step is shown; a
  denied step says so.
- A failed or denied step is visibly marked.
- Thinking is shown as a collapsed "Thinking" row when the CLI sends thinking content.
- Before the first reply Claude Code runs the start-up scripts of the user's plugins, which
  can take many seconds. "Starting…" says so, with how many of them are done.
- Once the answer is complete and only the plugins' closing scripts still run, the chat says
  "Finishing…".
- When Claude cannot be reached the chat says so and which try Claude Code is on.

### F4 · Approvals
- When Claude Code asks for permission, the conversation shows an approval card and the
  reply pauses until the user answers.
- For Edit and Write the card shows a diff of the change with the full file path. An edit is
  shown in its file, with the lines around each change.
- For Bash and PowerShell the card shows the complete command, never truncated.
- For any other tool the card shows the tool name and its full input as formatted JSON.
- Buttons: **Add note**, **Deny**, **Allow once**, and behind the chevron beside it
  **Always allow in this chat**.
  - "Always allow in this chat" is offered only when the CLI supplied a suggestion for it,
    and lasts only for that chat.
  - **Deny** denies at once. **Add note** opens a text box; "Deny and send" denies and
    sends the text to Claude as what to do instead.
- No button is focused by default and Enter does not allow.
- Closing the app or the chat with a card open counts as Deny.
- A desktop notification is out of scope for the first release (see Phase 8).

### F5 · Permission mode
A menu under the input box, as in the desktop app. The choice is remembered and can be
changed during a chat.

| Mode | CLI value | Behaviour |
|---|---|---|
| Auto (default) | `auto` | Claude Code runs on its own and asks only when its own safety check says so |
| Manual | `manual` | Every edit and command that needs approval shows a card |
| Accept edits | `acceptEdits` | File edits inside the folder are applied without a card; commands still ask |
| Plan | `plan` | Claude only reads and proposes a plan; approving it moves the chat to Manual |

`bypassPermissions` and `dontAsk` are never offered. Auto was added on the owner's
decision of 2026-12-22.

### F6 · Stop
The stop button interrupts the current reply, also while Claude Code is still starting. The chat stays usable and the partial reply
stays visible, marked as stopped.

### F7 · Attachments
- Add by the attach button, drag and drop onto the window, or paste from the clipboard.
- Images (PNG, JPEG, GIF, WebP; up to 5 MB each) are sent to Claude as image content and
  shown as thumbnails in the message.
- Any other file (up to 20 MB each) is copied into the chat's attachment folder and its
  path is given to Claude, which reads it with its own tools.
- Up to 10 attachments per message. Over-limit or unreadable files are rejected with a
  clear message before sending.
- Attachments appear as removable tiles at the top of the input before sending (05 §5).
- A click on a tile, before sending, opens a preview (05 §5): an image, a text file
  (Markdown and HTML as their source, as the desktop app shows them), and PDF, Word and
  PowerPoint files as pages and slides. Other binary files have none. The files of a sent
  message open the same way, from the chat's own copy.
- A PDF tile shows its first page and its page count. A PDF, Word or PowerPoint preview
  has a zoom menu and a download button, which saves a copy where the user says.
- Words in a PDF can be selected and copied, and "Find in document" marks each place a word
  stands, with Previous and Next (Enter and Shift+Enter).

### F8 · Chat history
- The left sidebar lists the app's chats, newest first: pinned ones under "Pinned",
  the others under "Recents". Archived chats are only on the all-chats page (F16).
- Each chat has a title: the first 50 characters of the first message. The user can
  rename it.
- The user can delete a chat after a confirmation. Deleting removes the app's copy and
  its attachments.
- Search (F17) filters by title and message text.
- Only chats created in this app, and terminal sessions the user imported (F34), are
  listed. A terminal session never appears by itself.
- History is stored by the app (see `02-ARCHITECTURE.md` §6) and stays readable after
  Claude Code deletes its own old transcripts.

### F9 · Resume
- Clicking a chat shows its full history and lets the user continue it in the same folder.
- If Claude Code no longer has the session (cleaned up, or the folder is gone), the chat
  opens read-only with a clear message and a "Start a new chat in this folder" button.

### F10 · Model picker
A menu under the input box, left of the mode button, listing the model aliases `fable`,
`opus`, `sonnet`, `haiku` plus "Default" (no `--model` flag). Names show the version
that Claude Code reports, such as "Sonnet 5.6"; the app holds no version numbers. Older
models that Claude Code reports are under "More models". The
same menu has "Effort": `low`, `medium`, `high`, `xhigh`, `max` or "Default" (no
`--effort` flag), limited to what the model supports. Both choices apply to the current
chat, are remembered for new chats and take effect on the next message.

### F11 · Themes
Light, dark and "match system", chosen in a small settings dialog. Default: match system.

### F12 · Health check
At start-up the app checks that `claude.exe` exists and reports a version. Messages:

| Condition | What the user sees |
|---|---|
| `claude.exe` not found | "Claude Code is not installed" with the install link shown as text and a Retry button |
| Not logged in or login expired (CLI reports an auth error) | "Open a terminal, run `claude`, log in, then click Retry" |
| Version older than the tested version | A dismissible warning; the app still runs |
| Usage limit reached (CLI reports it) | The CLI's message, shown in the chat |

### F13 · Settings
A dialog over the window, laid out as the desktop app's: a title with a close button, a
searchable list of sections on the left in groups, and rows of settings on the right.
Escape, the close button and a click outside close it; there is no "Done" button. It opens
on Usage. Changes apply at once.

- **Account:** F28.
- **Usage:** F25.
- **Appearance:** theme, response font, transcript width, zoom, motion, scroll to the
  bottom on send, code font size.
- **Your Claude:** instructions added to every new chat.
- **Notifications:** finished replies; questions and permission requests.
- **Privacy:** open the data folder; delete all chats, after asking.
- **Plugins:** what is in use, filtered by name and kind, with a link to the Plugins page.
- **Code:** default model and permission mode, send key, Claude Code's version and path,
  re-detect, import of terminal sessions (F34).
- **Desktop app:** version, run on startup, keep the computer awake, keyboard shortcuts.

Not offered, because they belong to the claude.ai account and not to this app: billing,
capabilities, wellbeing, uploading a photo, sign-in sessions and memory.

### F14 · Navigation
The top of the sidebar (and of the window when the sidebar is closed) has an app menu,
the sidebar toggle, Back and Forward. Back and Forward (Alt+Left, Alt+Right) move
between the chats and pages visited.

### F15 · Pin and archive
Settings, Code can archive sessions by itself after 1, 7 or 30 days without activity (Never
by default), at start and when the choice changes; pinned and running chats stay, and nothing
is deleted. The same page lists the folders the app knows, with Add folder and Remove (which
forgets it in the lists only), has Open Account, and shows Claude Code's settings.json in
Explorer without reading it.

A chat can be pinned, which lists it under "Pinned", or archived, which takes it out of
the sidebar. A new message in an archived chat brings it back.

### F16 · All chats
"View all" opens a page listing every chat with the time of its last message, in the
tabs Active and Archived, with a selection mode to archive or delete several at once.

### F17 · Search
Ctrl+K or "Search" opens a panel over the window with a search box, the matching chats
and "New chat". Arrow keys choose, Enter opens, Escape closes.

### F18 · Chat actions
The chat title has a menu (rename, pin, archive, delete). A finished message shows its
time on hover, and the last message can be sent again or edited; both add a new message,
because Claude Code cannot rewind a session.

### F19 · Projects (local)
A project is a name, a folder and standing instructions, kept by the app on this PC.
Its page lists its chats and starts new ones in its folder. The folder is optional and is
chosen in the Windows dialog; an untrusted one is asked about as usual. Instructions are
added to Claude Code's own instructions for the project's chats. Deleting a project keeps
its chats.

### F20 · Plugins
Plugins, connectors (MCP servers) and skills of the installed Claude Code.
Plugins: turn on or off, update, uninstall, and install one found by search in the known
marketplaces; installing asks first in a Windows dialog, because a plugin can run code on
this PC. Connectors:
sign in (Claude Code opens the browser) and remove. Skills are listed with the commands.
"Add" takes a new connector (a name and an `https` address) or marketplace (an `https`
address). The app shows what was typed in a Windows dialog and adds it only when confirmed
there; it never takes a command to run (S16).
An installed plugin shows the icon it ships with (a small PNG, read from its own folder,
never fetched); one without an icon, like a connector or a skill, shows its first letter.
The last lists are shown at once and refreshed behind them. The renderer names only an item
the main process itself listed.

### F21 · Scheduled messages
A saved prompt that the app sends on a schedule into a new chat, only while the app is
open. A request for approval waits for the user like any other.
A task runs every hour, day or week at a set time, or with "Run now". A time missed while the
app was closed is skipped. A task whose last chat is still busy or waiting is not started
again. The chat uses the default model and mode; a folder must be trusted.

### F22 · The add menu
The "+" button opens "Upload" (Ctrl+U), "Add folder" (before the chat starts), "Plugins"
and "Memory". "Plugins" is a searched list of "Connectors", the installed skills (picking
one puts `/name` in the message) and "Add or manage plugins"; "Connectors" opens a further
list of them with what each is waiting for, and "Manage connectors". "Memory", ticked by
default, is Claude Code's own memory across chats; unticked, no later message reaches a
process that reads or writes it (a reply in progress finishes first). An incognito chat
(F31) never does. The desktop app's "Your artifacts", Google Drive, "Record a
skill", "Design system", "Research" and "Tool access" need claude.ai and are left out.

A connector in use or switched off is shown ticked or not, and picking it switches it (the
owner's word, 2026-12-27). Claude Code keeps this choice for the chat's folder (its
whole Git repository, if it is in one), so it holds in the terminal there too. Other chats
take it up before their next message, except an incognito one, which could not be resumed
and keeps what it started with until it ends. A connector
waiting for something else opens "Manage connectors" instead.

### F23 · Commands
Typing `/` at the start of a message lists Claude Code's commands and skills, filtered as
you type: those of the chat's folder too, as the process started for it reports them. Arrows choose, Enter or Tab puts the command in the box, Escape closes the list.
The command is then sent like any message, and Claude Code carries it out. These the app
carries out itself, so that what it shows stays true: `/clear` starts a new chat;
`/model <name>`, `/effort <level>` and `/rename <title>` change the app's own choice;
`/usage` and `/config` open Settings; `/mcp` opens the Plugins page. Terminal-only and internal commands are listed too, as Claude Code reports them. `/focus` switches the
transcript view (F26).

### F24 · Greeting
A new chat greets by the time of day, with some variety, and by name when one is set.

### F25 · Usage
Settings shows the plan's limits as Claude Code reports them: the current session and the
week, each with its share used and when it resets. No model is called to read them.

### F26 · Transcript view
Normal shows the steps Claude takes, folded. Focus leaves out tool steps and thinking.
Thinking unfolds the thinking; Verbose unfolds the thinking and every step. A request for
approval is always shown. Chosen in Settings, under Code, and kept; `/focus` switches
Focus on and off.

### F27 · Appearance
As the desktop app's page: theme; interface font (Default, System, Serif); response font;
transcript width; zoom; motion; contrast (System, Increased); popups (On-screen or
Auto-dismiss, for the error popup, which goes after 8 seconds); dynamic conversations
(older messages are not laid out until scrolled to); scroll on send; single-key shortcuts
(typing anywhere writes a message, `/` goes to a list's search); a light and a dark code
theme with samples; code font (an installed font's name: letters, digits, spaces, dots and
hyphens only); code font size.

### F28 · Account
The avatar (the name's first letter), full name, what Claude should call you, greet by
name, and "What best describes your work?" with the desktop app's choices; the last two
texts are told to every new chat. Then the email, organization, organization ID (with copy)
and plan that `claude auth status` reports, asked when the page or the account menu opens
and kept only in memory. What belongs to claude.ai opens there in the browser. The account
menu is headed by the email and also has Help and View all plans.

The account menu's "Claude replies in" submenu (the desktop app's language menu) sets the
language of Claude's replies, not of this app, which stays in English: Default (nothing is
added), English, Français, Deutsch, Hindi, Indonesia, Italiano, 日本語, 한국어, Português
(Brasil) and Español. A choice is added to the instructions of chats started afterwards.

### F29 · The chat list
A saved chat's menu also has "Open in new window" (one window per chat, showing only that
chat; closing it denies
the requests that chat is waiting on) and "Copy link". The link works inside this app only:
pasted into Search it shows the chat. Nothing is registered with Windows (S8).

A chat's menu, as the desktop app's: Pin (P), Mark as unread (U), Rename (R), Move to
section (F32), Move to project, Archive (A), Delete (Backspace); the letters work while the
menu is open. A reply
that arrives while its chat is not shown marks it unread, and opening it clears that.
Recents has a filter: Status (Active, Archived, All), Last activity (All, 1, 3, 7, 30
days), Scheduled (Shown, Hidden), Group by (None, Date, Project), Sort by (Last activity,
Created, Name), remembered on this PC. Pointing at a chat shows its title and date.

### F30 · Data and background
Privacy: links to Anthropic's Privacy Center and Policy and to the account's model-training
choice, and Export data, which asks for a folder and writes chats, projects and sections
(F32) to one JSON file, never over an existing one. Desktop app: the space chats take; "Keep
running in the system tray" (off by default), where closing the window hides it and denies open approvals
(S23); "Quick entry shortcut" (off by default), Ctrl+Alt+Space brings the window forward.

### F31 · Incognito chat
A ghost button on the new-chat screen starts a chat that is not kept: it is not in the
sidebar, search, history or export, Claude Code is started with
`--no-session-persistence`, and leaving it (or quitting) removes its attachments. If its
process has to start again, the earlier messages are lost and the chat says so.

### F32 · Sections
Headings of the user's own that group chats in the sidebar.

- **Make one:** "New section", the last row of the Recents filter menu, or the last row of a
  chat's "Move to section", which also moves the chat there. Both ask for the
  name in a small dialog, so it works with the sidebar closed and in a chat's own window. A
  name has 1 to 50 characters after trimming. Two sections cannot have the same name,
  whatever the capitals; the dialog says so and stays open. There can be up to 50.
- **Move a chat:** "Move to section" in the chat's menu, above "Move to project": "No
  section", each section with a check mark on the current one, then "New section", which is
  the only row while there are no sections. A chat is in one section at most. Its section and
  its project (F19) do not affect each other.
- **Order in the sidebar:** Pinned, then the sections in the user's order, then Recents. A
  chat in a section is not under Recents as well. A pinned chat is shown under Pinned only,
  and goes back to its section when unpinned.
- The filter (F29) applies to every heading: Status, Last activity, Scheduled and Sort by
  work inside sections. Group by divides only the chats that are in no section.
- A section heading folds like the others. It is shown even when empty, with the muted text
  "No chats", or "No chats match" when the filter hides chats in it that are not archived.
- **Change one:** the heading's "⋯" menu has Rename, Move up, Move down and Delete; a move
  that is not possible is left out. Deleting
  asks first when the section holds chats, and deletes no chat: they go back to Recents.
- Archiving keeps the section, so a chat that comes back returns to it. The all-chats page
  (F16) and search (F17) do not show sections.

Not included: dragging, colours or icons, and sections inside sections.

### F33 · Edit sidebar
The user chooses which pages the sidebar lists.

- It covers the pages Projects, Scheduled and Plugins. New, Search and the chat list always
  stay.
- A last row, "More", opens a menu with the hidden pages, a line, and "Edit sidebar…". It is
  always there, so a hidden page is never out of reach. While a hidden page is open, "More"
  is shown as the selected row.
- "Edit sidebar…" opens a dialog with one row per page: a check box, its icon and its name.
  Changes apply at once and are kept on this PC. Done, the close button and Escape close it.
- The order is fixed, as in the desktop app. At first every page is shown, and so is a page
  added to the app later, until the user hides it.

Hiding a page changes only the sidebar: scheduled messages still run and plugins still work.

### F34 · Import terminal sessions
Copies conversations held with Claude Code in a terminal into the app, where they can be
read, searched and continued (owner, 2026-12-24). Nothing is imported by itself.

**Opening it.** "Import Claude Code sessions" under the box on the new-chat screen, until
the first import, and always in Settings, Code. The app reads no session file before the
user opens this panel, so the row shows no count (the desktop app's does). It is not
offered in an incognito chat (F31) or a chat's own window (F29).

**Choosing.** The panel lists the terminal sessions on this PC, latest first: title, folder
and when it was last used. A search box filters by title and folder. The user ticks some,
or "Select all", which takes what the search shows, and presses "Import 12". The panel
says: "The app makes its own copy. Your terminal sessions are not changed."

- Listed are sessions started in a terminal. Left out are this app's own chats, sessions
  started by other programs, sessions already imported, and ones with no conversation in
  them (only commands such as `/model`).
- The title is the one Claude Code gave the session, else the start of the first message,
  as for any chat (F8), else "Untitled session".
- A session file over 200 MB is listed, but cannot be ticked, and says it is too large.
- The panel shows when it is reading, when there is nothing to import, and when the
  sessions could not be read.

**Importing.** Sessions are copied one after another with a count ("Importing 3 of 12") and
a Cancel button, which keeps the finished ones. Each session is imported whole or not at
all. At the end the panel says how many were imported and names each one that was not, with
the reason. No model is called and no `claude.exe` is started.

- Copied: what the user typed, Claude's replies, its thinking where there is text, and each
  tool step with its result.
- Left out: what Claude Code added by itself (reminders, notices, summaries made when a
  long conversation was compacted), prompts the user rewound and typed again, with what
  followed them, and the inner steps of subagents. A picture is shown as a chip without the
  picture.
- Old permission requests are not shown as cards; a step that was refused is marked as
  failed.
- The chat keeps the dates of its first and last message, so it takes its place among the
  others.

**Continuing.** An imported chat is an ordinary chat in every other way.

- It continues as a copy: Claude Code is given the terminal session to start from and a new
  session of its own. The terminal session is never written to, and what is said in one
  afterwards does not appear in the other.
- It uses the app's permission mode, model and effort, not those of the terminal.
- If the folder it was held in is one the app knows and the user has trusted, it runs there.
  Otherwise the chat can be read, and "Choose folder to continue" stands in place of the
  message box, with the old folder's path. It opens the Windows folder dialog, at the old
  folder if that still exists; another folder may be chosen, for a project that has moved.
  The trust question follows as for any folder (F1).
- Claude Code is not started ahead for it. If the terminal session has grown since the
  import, the app copies it again when the chat is opened, so what is shown is what Claude
  knows. If it grew while the chat was open, sending copies it again, says so and keeps the
  message in the box, to be sent once the new part has been read.
- If Claude Code has already deleted the terminal session (after 30 days, unless the user
  changed that), the chat stays readable but cannot be continued (F9); if no folder was
  chosen for it, the button there starts a new chat without one. Once it has had a reply in
  the app it no longer needs the terminal session.
- The first message sends the earlier conversation to Claude again, so in a long chat it can
  use much of the plan's limit. The panel says so.

Deleting an imported chat removes the app's copy only; the terminal session can then be
imported again.

Not included: importing from the Claude desktop app, from claude.ai or from another PC;
keeping the two in step; and sending chats back to the terminal.

### F35 · Writing ahead
- While Claude works, waits for an approval or is finishing, the next message can be written
  and sent. It waits in a short list above the box, "Sent after this reply", and is sent when
  the reply has ended, one message per reply, also when another chat is being looked at.
- Each waiting message can be put back in the box to change it, or removed.
- After Stop, an error or a lost session nothing is sent by itself: the waiting messages go
  back in the box, before anything typed since. Their attachments go back too if the chat is
  still shown.
- Commands the app carries out itself (F23) are carried out at once.
- The list is kept in memory only, like unsent text (F2), and goes with a deleted chat.

### F37 · Updates the user chooses
"Check for updates" in the account menu and in Settings, Desktop app, asks this project's
GitHub releases whether there is a newer version (owner, 2026-12-26). The app never asks by
itself.

- The panel says it is checking, then that this is the newest version, or which version is
  available with a "Download" button, or that the check failed.
- While downloading it shows how far it is. Closing the panel does not stop the download.
- Then "Restart and install": the app closes, running replies are stopped as at any quit,
  the installer runs and the app opens again. Chats and settings stay.
- It works in the installed app only: a build run from the source reports a failed check.
- A version that starts with `0.` also sees pre-releases; from 1.0 only full releases.

The installer is not signed. The hash check proves the download matches the release, not who
made the release: whoever controls the GitHub account controls the update.

### F36 · Claude's questions
When Claude asks a question with choices (`AskUserQuestion`), in any permission mode, a
question card stands in place of the approval card. The step has no row of its own.

- One question at a time, with "n of m" and arrows when there are several.
- A single choice shows its options with letters and their descriptions; a multiple choice
  shows checkboxes and how many are selected. Every question also has "Something else", a
  box for the user's own words.
- Choosing a single option moves to the next question. Nothing is sent by choosing.
- **Skip** leaves the question unanswered. **Send** ("Send all" for several) is on the last
  one; Skip on the last one sends what was answered before.
- Nothing is chosen or focused by default, the card can do nothing for half a second, and
  sending takes a mouse click (S23, S26).
- Once answered, each question stays in the chat with its answer, or "Skipped". Stop denies
  the question like any request.
- Previews that Claude attaches to an option are not shown.

### F38 · Changed files
Once an answer is over, a card at its end lists the files Claude edited or wrote in it, each
with the lines added and removed (owner, 2026-12-26). A row opens the differences. Their lines
are numbered by their place in the file at the time of that edit, here and in an opened step; an edit that replaced
every match, or whose place Claude Code does not say, has no numbers (owner, 2027-01-01).

- Only steps that succeeded count. Several edits of one file add up.
- The counts are of what the steps changed; a file rewritten with Write counts all its lines
  as added. Changes made by a command are not seen.
- The card opens nothing outside the app and has no "Undo".

### F39 · Usage meter
The line under the box shows "Context n%", "5-hour n%" and "Week n%" (owner, 2026-12-26).

- The figures are what Claude Code reports while it answers; the app asks for nothing.
- They appear after the first reply since the app was opened. Context is per chat; the
  limits are the account's, so every chat shows the same.
- A limit whose reset time has passed is not shown. From 80% a figure is in the warning
  colour. Pointing at one says when it resets.

### F40 · Anthropic's skills
So that Claude is equipped for a task without the user knowing what a skill is (owner,
2026-12-26). Claude itself picks an installed skill; with none that fits it works as before.

- The new-chat screen asks once: "Add Anthropic's skills?" with "Add skills" and "Not now".
  After "Add skills", Claude Code downloads `github.com/anthropics/skills` and a Windows
  dialog lists its groups; "Install" installs them for the Windows user, so they work in
  every chat, folder and terminal.
- Once a day, while the app is open, the installed groups are updated, new skills in them
  included. A group published later is offered on the new-chat screen, never added by
  itself. A group the user removed stays removed.
- Plugins, Skills tab: what is installed, when it was last updated, "Add" for a group not
  installed, and "Stop updating". "Add skills" there undoes "Not now".
- "Stop updating" stops the app's updates. Claude Code may still update Anthropic's source
  itself; `/plugin` in a terminal turns that off.
- Claude Code needs Git for this. Without it the app says so and where to get it; the app
  has to be restarted after Git is installed.
- The five groups of 2026-12-26 take about 2,500 tokens of context in every session.
  Programs some skills need, such as Python, are not installed by the app: Claude asks.
  Skills also synced from a claude.ai account are then listed twice.

### F49 · Undo file changes
"Undo" on the newest changed-files card (F38) puts the files back as they were before that
answer, after a confirmation that says what will happen. It uses Claude Code's own
checkpoints, so only changes made with its write and edit tools are undone, not what a
command did. A copy of the current version of every file it touches goes to the Recycle Bin first. It
undoes nothing, and says which files, when one was changed since Claude left it or lies
outside the chat's folder. It is not offered in an incognito chat, which keeps no
checkpoints, nor on answers from before this was built (added by the owner, 2026-12-27).

### F48 · Environment and outputs
A button in the chat's header opens a panel beside the chat with its folder, whether memory
is on, the connectors that need attention and the files Claude made in the chat (one entry
for each name, the newest); choosing a
file opens it (added by the owner, 2026-12-27).

### F47 · Text files beside the chat
"Open" on a row of the changed-files card (F38) or a file step shows that file, as it is
now, in the panel of F41: plain text with line numbers and "Copy". Several files stay open
as tabs, and "Full width" gives the panel the width of the chat too. Only a plain text file below the
chat's folder is read, up to 200 000 bytes (added by the owner, 2026-12-27).

### F46 · Open in editor
"Open in editor" on a row of the changed-files card (F38) or a file step opens that file in
VS Code, or in Notepad where VS Code is not installed. Only a plain file below the chat's
folder is opened, and it is never run (added by the owner, 2026-12-27).

### F45 · Files after "@"
Typing "@" at the start of a word lists up to twenty files of the chat's folder whose path has
what follows; choosing one puts `@path` in the box, quoted when it has a space. Names that
start with it come first. Links are not followed or listed, nor hard links, nor a name Claude Code would read as another
path (starting with "~", with a space before "@", or holding "#"), and `.git`, `node_modules` and Claude's
credentials are left out, and at most 5000 entries are looked at. On the new-chat screen it
works once the chat's process has been started ahead (added by the owner, 2026-12-27).

### F44 · Keys between chats
Ctrl+Shift+[ and Ctrl+Shift+] open the previous and next chat in the sidebar's order, going
round. Ctrl+W closes the open chat (the new-chat screen shows; a running reply goes on).
Ctrl+/ lists every shortcut. None of these work in a chat's own window or under a dialog
(added by the owner, 2026-12-27).

### F43 · Export a chat
"Export as Markdown" in a chat's menu saves what was said in it, with the names of attached
files, to a `.md` file the user picks. Steps, thinking and approval cards are left out. So
that a preview of the file loads nothing (S11), a space is put inside every `<tag` and `![`,
code blocks included, so HTML in the file reads `< div>`. An
incognito chat is never saved, so it has no menu (added by the owner, 2026-12-27).

### F42 · Find in chat
Ctrl+F opens "Find in chat" over the chat on show: every place the words stand is marked,
"2 of 5" says where you are, Enter or "Next" goes on, Shift+Enter or "Previous" goes back,
and Escape or "×" closes it. Text inside a folded step is not searched (added by the owner,
2026-12-27).

### F41 · Files Claude makes
A Word, Excel, PowerPoint, PDF or CSV file that appears or changes in the chat's folder
while Claude answers gets a card under the answer, however it was made (2026-12-27, to match
the desktop app; the owner asked for it). The card shows the name and the kind.

- A panel beside the chat shows the newest of them by itself when the answer ends, and any
  card's file on a click (owner, 2026-12-27). Closing it, or changing chat, hides it. A
  narrow window shows it over the chat. It does not take the keyboard from the message box.
- PDF, Word, PowerPoint, Excel and CSV are all previewed. An Excel file shows its sheets as
  tables: values, percentages and money as formatted, and a formula where the file holds no
  value for it. Colours, merged cells and charts are not drawn.
- "Open in Word", "Open in PowerPoint" or "Open in Excel" (a PDF: "Open") opens the file
  where Claude made it in the program Windows uses for it (S13, owner, 2026-12-27).
- "Save as" writes a copy where the user says. "Show in Explorer" selects the file where
  Claude made it.
- The card keeps the file as it was when the answer ended, also after reopening the chat.
- At most ten cards an answer, the newest first. Not looked for: deeper than two folders,
  dot folders, `node_modules`, and files over 20 MB. In a shared folder, a file the user
  or another chat wrote at the same time gets a card too. A saved chat gets no cards for
  an answer during which an incognito chat answered in the same folder (F31).
- Every chat is told to save such files in its folder, not to search the drive for a
  missing library, and to ask before installing one. It is also told what is quick on
  Windows, and to check a file with the same libraries, not by starting an Office program.
- The app brings its own Python with the libraries for Word, PowerPoint, Excel and PDF
  files, so a PC without Python can make them (owner, 2026-12-27). Claude is told where it
  is; the user's own Python is left as it is (S50).

## 8. Later features (agreed, not in the first release)

`@file` suggestions in the input; a task-list panel; several chats
running at once beyond the first-release limit; "open in editor" links; export a chat to markdown; editing a message older than the last
one. See Phase 8 in `06-PLAN.md`.

## 9. Acceptance criteria for the first release

- A1. Installing and launching needs no admin rights and opens no console window, at
  launch or when a message is sent.
- A2. With Claude Code logged in and no `ANTHROPIC_API_KEY` set, a message gets a
  streamed reply.
- A3. Asking Claude to create a file shows an approval card; Deny leaves no file on disk;
  Allow creates it.
- A4. Asking Claude to run a shell command shows the complete command before it runs.
- A5. Stop ends a long reply within 2 seconds and the next message works.
- A6. An attached image is described correctly by Claude; an attached text file is read.
- A7. After quitting and relaunching, every chat is listed and can be continued.
- A8. A chat created in the app does not appear in the Claude desktop app's chat list.
- A9. Every MUST in `04-SECURITY.md` passes its check.
- A10. Side by side with the reference screenshots, the layout, spacing and colours match
  to the tolerance in `05-UI.md` §9.
