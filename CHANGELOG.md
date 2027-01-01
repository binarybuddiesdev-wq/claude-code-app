# Changelog

Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). The first release is
1.0.0.

## [Unreleased]

### Fixed

- The changes of an edit are numbered by their place in the file.

## [1.0.0] - 2026-12-27

### Added

- "Undo" puts the files back as they were before the last answer; copies of the current
  versions go to the Recycle Bin first.
- An "Environment and outputs" panel, from the chat's header.
- "Open in editor" on a file Claude worked on: VS Code, or Notepad without it.
- A file Claude worked on opens beside the chat as text with line numbers, with tabs, copy
  and full width.
- Word, Excel, PowerPoint, PDF and CSV files that Claude makes show as cards under the
  answer and open beside the chat, with "Open in Word" (or Excel, PowerPoint), "Save as"
  and "Show in Explorer".
- Excel files can be previewed.
- Ctrl+F finds words in the chat.
- Typing "@" suggests the files of the chat's folder.
- Files waiting to be sent stay with their chat when another one is opened.
- Icons in the chat menu, and the shortcut shown on pointing at New.
- A chat can be exported as a markdown file.
- Keys for the previous and next chat and closing a chat, and a list of shortcuts (Ctrl+/).
- Words in a PDF can be selected, copied and searched.
- Connectors can be switched off and on in the "+" menu.
- A PowerPoint chart with grouped categories shows its labels.
- The installer brings Python with the libraries for these files, so a PC without Python can
  make them.
- Each answer ends with the files it changed, with lines added and removed; a row opens the
  differences.
- Anthropic's skills can be added from the new-chat screen; they are kept up to date once
  a day.
- The line under the box shows how full the context is and how much of the 5-hour and weekly
  limits is used.
- "Check for updates": the app looks, downloads and installs a newer version, each on your
  click. It never checks by itself.
- Import conversations held with Claude Code in a terminal, to read, search and continue
  them.
- "Claude is AI and can make mistakes." under the box of a chat.
- Claude's questions can be answered: choices, several choices or your own words, one
  question at a time, and the answers stay in the chat. Before, they showed as raw data and
  Claude heard no answer.
- "More" in the sidebar, with "Edit sidebar…": choose which pages the sidebar lists.
- Two Claude Code processes wait ready, so a new chat no longer waits for plugin start-up
  scripts; skills and connectors removed outside the app drop out of the menus.
- A click on an attached file, before sending, previews it: images, text, PDF and Word
  files as pages, PowerPoint as slides, with zoom and download. A PDF tile shows its first page.
  The files of a sent message open the same way.
- The "+" menu has a searchable Plugins list: connectors, installed skills, manage plugins.
- "Memory" in the "+" menu turns Claude Code's memory off for new chats.
- Chat with the installed Claude Code CLI: streaming replies, tool steps, approval
  cards, stop, and resume.
- Modes, model and effort pickers, slash commands and the Focus transcript view.
- Chat history, search, projects, scheduled messages and incognito chats.
- Sections: headings of your own that group chats in the sidebar.
- Writing the next message while Claude is still working.
- Attachments by button, drag and drop, or paste.
- Plugins, connectors, marketplaces and skills.
- Settings, including usage, account, folders, reply language and Code settings.
- One window per chat ("Open in new window") and chat links ("Copy link").
- Per-user Windows installer.

### Changed

- Every chat is told to save such files in its folder, not to search the drive for a missing
  library, and to ask before installing one.
- Code and file changes have syntax colours; a change is shown with line numbers, coloured
  bars and the words that differ, on an approval card inside its file.
- The approval card matches the desktop app's: a title naming the file, "Add note", "Deny"
  (at once) and "Allow once", with "Always allow in this chat" behind its chevron.
- Tool steps have no icons, show lines added and removed, and fold into one box from two
  steps on. A waiting card has "Needs your input" above it.
- Claude's replies are in a serif font unless Sans serif is chosen in Settings; headings are
  small and tables have row lines only.
- Attached files are tiles as in the desktop app: a drawing per file type, the line count or
  size, and one row that scrolls.
- The first reply comes much sooner: the app starts no other Claude Code process while a
  chat is starting, and "New" finds one ready after a reply.
- Steps read in plain words, an edit opens as a diff, and a finished run of steps folds
  into one line.
- "Starting…" says when it waits for plugins' scripts, and "Finishing…" when only they
  still run.
- The `/` list has the commands of the chat's own folder.

### Fixed

- A chat stopped before any reply could fail to continue after sitting idle.
- With no connection the chat says so and which try it is on, instead of "Starting…".
- Showing Claude Code's settings opens the file under `CLAUDE_CONFIG_DIR` when that is set.
- Stop works at once while Claude Code is still starting.
- Claude follows the reason given with Deny instead of taking it for an error.
- A chat's menu in the sidebar is no longer cut off at the top of the list.
- Electron's own keys could reload the window; file dialogs could open behind the app;
  a chat's own window had the same title as the main one; the smallest window scrolled
  sideways at 200% zoom.
