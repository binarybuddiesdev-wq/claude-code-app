# Using Claude Code App

## Before the first start

Install Claude Code and sign in once from a terminal. The app uses that login and never
sees your password or token.

## Installing

Download the installer with the button in the README and run it
(`Claude-Code-App-Setup.exe`, or the same file with its version in the name). It installs for you only, with no
administrator rights. The installer is not signed, so Windows shows a warning first:
choose "More info", then "Run anyway".

## Chatting

- Type and press Enter. Shift+Enter starts a new line.
- A chat runs in the app's own folder unless you choose one under the message box. A
  new folder asks whether you trust it.
- Attach with the plus button, by dropping files on the window or by pasting a picture:
  10 files at most, 5 MB per image, 20 MB per other file.

While Claude works you can already write the next message: it waits above the box and is sent
when the reply ends. The pencil puts it back in the box, × removes it, and Stop gives all of
them back.

Each step says what Claude did. Click it to see the change or the output. When Claude has
moved on, a long run of steps folds into one line; click that to see them.

"Starting…" can take many seconds the first time: Claude Code runs the start-up scripts of
your plugins before it reads your message.

## Conversations from a terminal

"Import Claude Code sessions", under the box on a new chat until your first import and always
in Settings, Code, lists the conversations you have had with Claude Code in a terminal. Tick
the ones you want and they are copied into the app; the terminal sessions are not changed.
To continue one, choose its folder when asked. Its first reply sends the whole earlier
conversation to Claude again, which can use much of your plan's limit. Claude Code deletes
old sessions (after 30 days by default); a copy you have not continued by then can be read
but not continued.

## The sidebar

"More" in the sidebar has "Edit sidebar…", to choose which pages the sidebar lists. A hidden
page stays reachable under "More".

## Sections

A section is a heading of your own in the sidebar. Choose "Move to section" in a chat's "⋯"
menu, then "New section" or one you already have. "New section" is also in the filter menu
beside Recents. The "⋯" beside a section's name renames, moves or deletes it; deleting a
section keeps its chats.

## Projects

Projects in the sidebar keeps a name, an optional folder and standing instructions. "New
chat" on a project's page starts a chat that follows them. Deleting a project keeps its chats.

## Plugins

Plugins in the sidebar lists the plugins, connectors and skills your Claude Code has. Turn a
plugin on or off, update or uninstall it, or install one found by search. Sign in to or remove
a connector. Adding a local command as a connector is done in a terminal.

## Scheduled

Scheduled sends a saved message into a new chat every hour, day or week, only while the app
is open. Times missed while it was closed are skipped. An approval waits for you in that chat.

## Permissions

The mode button under the message box decides what Claude may do without asking.

| Mode | What happens |
|---|---|
| Manual | Claude asks before using tools that need your permission. |
| Accept edits | File edits in the folder apply without asking. Commands still ask. |
| Plan | Claude only reads and proposes a plan. |
| Auto | Claude runs on its own, without asking unless something looks unsafe. |

The app starts in Auto. A request is answered only by clicking its card.

Claude can also ask you a question, in any mode. Pick from the choices or write your own
under "Something else", then click Send. Skip leaves a question unanswered.

## Settings

Ctrl+, or Settings in the menu at the bottom of the sidebar: theme, default model, default mode, where Claude Code
was found, and the data folder.

## Keyboard

| Keys | Action |
|---|---|
| Ctrl+N | New chat |
| Ctrl+K | Search chats |
| Ctrl+U | Attach files |
| Alt+Left, Alt+Right | Back, Forward |
| Ctrl+B | Show or hide the sidebar |
| Ctrl+, | Settings |
| Esc | Stop the reply |

## Your data

Chats and attached files are kept in `%APPDATA%\Claude Code App\`, unencrypted. The
app's own working folder is `Documents\Claude Code App`. Claude Code keeps its own copy
of each session under your user folder. Deleting a chat here removes the app's copy.
Uninstalling keeps your data.

## Updates

"Check for updates", in the account menu or in Settings, Desktop app, asks this project's
GitHub releases for a newer version. Nothing happens unless you click: first the check, then
"Download", then "Restart and install". Chats and settings stay. The installer is not signed,
so an update is only as trustworthy as the project's GitHub account.

## If something is wrong

- "Claude Code was not found": install it, then press Retry.
- Signed out: run `claude` in a terminal and sign in.
- A chat is read-only: Claude Code no longer has that session. Start a new chat.
- Slow first reply: your own Claude Code plugins and servers load first.

## Settings, commands and models

Settings (Ctrl+, or the menu at the bottom left) holds your name and personal instructions,
what Enter does, notifications, open at login, theme, text size, chat font, the default model
and permission mode, the Claude Code location, the shortcuts and your data.

Type `/` at the start of a message to list Claude Code's commands and skills.

Older models are under "More models" in the model menu.

On the Plugins page, "Add" takes a connector or a plugin marketplace by its `https` address.
Windows asks you to confirm it first.

