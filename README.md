# Claude Code App

A private Windows desktop chat app that drives the locally installed Claude Code CLI.
The name was chosen by the owner for a personal tool. It is not an Anthropic product and
must not be presented or distributed as one.

**Status:** Phases 0 to 7 of [docs/06-PLAN.md](docs/06-PLAN.md) are built; most are not yet
reviewed. How to use it: [docs/USER-GUIDE.md](docs/USER-GUIDE.md).

## Building the installer

Needs Node 24 or newer and pnpm 11.15.1.

```
pnpm install --frozen-lockfile
pnpm package
```

The installer is written to `dist/`. It installs for the current user only and needs no
administrator rights. It is not signed, so Windows asks before running it.

## What it is, in one paragraph

A standalone Electron window that looks and behaves like the chat interface of the Claude
desktop app. Instead of talking to claude.ai, it starts the installed `claude.exe` in the
background, in a project folder the user picks, and shows the conversation, the tool
activity and the approval prompts. It uses the Claude Code login that is already on the
machine. It needs no API key, no server and no container. Chat history is kept by the app
on this PC only.

## Why it exists

Chats made in the Claude desktop app are saved to the Claude account. The owner wants a
chat interface for coding work whose history stays only on their own PC.

## Read in this order

| File | What it answers |
|---|---|
| [docs/01-SPEC.md](docs/01-SPEC.md) | What the app does: goals, non-goals, features, acceptance criteria |
| [docs/02-ARCHITECTURE.md](docs/02-ARCHITECTURE.md) | Stack, processes, modules, storage, IPC |
| [docs/03-CLI-PROTOCOL.md](docs/03-CLI-PROTOCOL.md) | How the app talks to `claude.exe`, with tested message shapes |
| [docs/04-SECURITY.md](docs/04-SECURITY.md) | Threat model and the controls that must be in place |
| [docs/05-UI.md](docs/05-UI.md) | Layout, components, look and feel |
| [docs/06-PLAN.md](docs/06-PLAN.md) | Build phases, tasks and how to check each one |
| [docs/07-CODE-DESIGN.md](docs/07-CODE-DESIGN.md) | Layers, dependency rules, interfaces, errors, state, tests, coding standards, review gate |
| [CLAUDE.md](CLAUDE.md) | Standing rules for the implementing agent |
| [.claude/skills/](.claude/skills/) | Eight project skills: working checklists for coding, React, security, UI, dependencies, verification, commits and phase review |
| [spikes/](spikes/) | Two throwaway scripts that proved the CLI protocol on this machine |

## Open items for the owner

These do not block Phases 0 to 5 of the plan.

1. **Screenshots.** Put screenshots of the installed Claude desktop app in
   `docs/reference/screenshots/` (see the list in `docs/05-UI.md`). The UI document
   describes the layout from memory; the screenshots are what Phase 6 matches against.
2. **Terms of use.** Anthropic's Claude Code legal page says a subscription login is for
   "ordinary use of Claude Code and other native Anthropic applications" and that an end
   user may sign in to "the unmodified Claude Code binary with their own Claude
   subscription". This app runs that unmodified binary for one person's own use and never
   reads the login token. That reading has not been confirmed with Anthropic. Do not
   distribute the app to other people on this basis.
3. **Plan visibility.** Nobody has checked what a plan administrator can see of Claude
   Code activity. The app keeps history out of the account's chat list; it does not hide
   usage from the plan.
4. **Icon.** Supply an app icon of your own. It must not be the Claude or Anthropic logo.
