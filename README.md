# Claude Code App

A Windows desktop chat app that drives the locally installed Claude Code CLI. It is a
personal project, **not an Anthropic product**, and is not endorsed by Anthropic.

It starts the installed `claude.exe` in the background and shows the conversation, tool
activity and approval prompts in a chat window laid out like the Claude desktop app. It
uses the Claude Code login already on your PC and needs no API key or server. Chat
history is kept by the app on your PC (Claude Code keeps its own copy of each session,
and your messages are sent to Anthropic by `claude.exe` as usual).

**Status:** in development, no release yet. Phases 0 to 8 of [docs/06-PLAN.md](docs/06-PLAN.md)
are built; most are not yet reviewed. See [CHANGELOG.md](CHANGELOG.md).

## Install

Needs Windows, [Claude Code](https://claude.com/claude-code) installed and signed in,
Node 24 or newer and pnpm 11.15.1.

```
pnpm install --frozen-lockfile
pnpm package
```

Run `dist/Claude Code App Setup <version>.exe`. It installs for the current user only and
needs no administrator rights. It is not signed, so Windows warns before running it.

How to use it: [docs/USER-GUIDE.md](docs/USER-GUIDE.md).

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
