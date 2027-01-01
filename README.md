# Claude Code App

A Windows desktop chat app that drives the locally installed Claude Code CLI. It is a
personal project, **not an Anthropic product**, and is not endorsed by Anthropic.

It starts the installed `claude.exe` in the background and shows the conversation, tool
activity and approval prompts in a chat window laid out like the Claude desktop app. It
uses the Claude Code login already on your PC and needs no API key or server. Chat
history is kept by the app on your PC (Claude Code keeps its own copy of each session,
and your messages are sent to Anthropic by `claude.exe` as usual).

![A chat with Claude's reply and the code it wrote](docs/images/chat.png)

![Claude asking a question with choices to click](docs/images/question.png)

**Status:** version 1.0.0, the first release. Phases 0 to 8b of
[docs/06-PLAN.md](docs/06-PLAN.md) are built; most are not yet reviewed. See [CHANGELOG.md](CHANGELOG.md).

## Install

You need:

- Windows 10 or 11.
- [Claude Code](https://claude.com/claude-code) installed, and signed in once: open a
  terminal, run `claude` and sign in. The app uses that login; it has no sign-in of its own.

Then:

1. [**⬇ Download for Windows**](https://github.com/binarybuddiesdev-wq/claude-code-app/releases/latest/download/Claude-Code-App-Setup.exe)
   (or pick a version on the [Releases](../../releases) page).
2. Run it. The installer is **not signed**, so Windows shows "Windows protected your PC".
   Click **More info**, check that the file name is the one you downloaded, then
   **Run anyway**. Only do this for a file taken from this repository's Releases page.
3. It installs for your user only, needs no administrator rights and starts by itself.

`SHA256SUMS.txt` next to the installer shows whether a download arrived whole
(`Get-FileHash <file>` in PowerShell). It does not prove who built it.

To get a newer version later, use "Check for updates" in the account menu.

Documents that Claude makes (Word, Excel, PowerPoint, PDF, CSV) show as cards under the
answer and open beside the chat, to read, open in their program, save or show in Explorer.
The app brings its own Python for making them, so nothing else needs installing.

The app offers to add Anthropic's skills (documents, presentations and more). That needs
[Git](https://git-scm.com/downloads/win); once added, Claude Code updates them once a day.

If the app says Claude Code is not installed or asks you to sign in, do the step it names
and click Retry. To remove the app, use "Installed apps" in Windows settings; your chats
stay in `%APPDATA%\Claude Code App`.

How to use it: [docs/USER-GUIDE.md](docs/USER-GUIDE.md).

### Build it yourself

Needs Node 24 or newer and pnpm 11.15.1.

```
pnpm install --frozen-lockfile
pnpm package   # also downloads the pinned Python for documents from python.org and PyPI
```

The installer is then in `dist/`.

## Develop

`pnpm dev` starts the app. See [CONTRIBUTING.md](CONTRIBUTING.md).

| File | What it answers |
|---|---|
| [docs/01-SPEC.md](docs/01-SPEC.md) | What the app does: goals, features, acceptance criteria |
| [docs/02-ARCHITECTURE.md](docs/02-ARCHITECTURE.md) | Stack, processes, modules, storage, IPC |
| [docs/03-CLI-PROTOCOL.md](docs/03-CLI-PROTOCOL.md) | How the app talks to `claude.exe` |
| [docs/04-SECURITY.md](docs/04-SECURITY.md) | Threat model and required controls |
| [docs/05-UI.md](docs/05-UI.md) | Layout, components, look and feel |
| [docs/06-PLAN.md](docs/06-PLAN.md) | Build phases and how to check each one |
| [docs/HANDOFF.md](docs/HANDOFF.md) | Where the work stands: read first in a new session |
| [docs/NEXT.md](docs/NEXT.md) | What to build next, and known faults |
| [docs/07-CODE-DESIGN.md](docs/07-CODE-DESIGN.md) | Layers, interfaces, errors, state, tests, review |
| [CLAUDE.md](CLAUDE.md) | Standing rules for anyone, or any agent, writing code |
| [.claude/skills/](.claude/skills/) | Working checklists, one per kind of task |

## Before you use or share it

- **Terms of use.** Anthropic's Claude Code legal page says a subscription login is for
  "ordinary use of Claude Code and other native Anthropic applications". This app runs
  the unmodified `claude.exe` and never reads the login token, but that reading has not
  been confirmed with Anthropic. Check the current terms for your own case.
- **Plan visibility.** The app keeps history out of your claude.ai chat list. It does not
  hide usage from your plan or its administrator.
- **License.** [MIT](LICENSE). It covers this code only, not Claude Code or Anthropic's names.

Security reports: [SECURITY.md](SECURITY.md).
