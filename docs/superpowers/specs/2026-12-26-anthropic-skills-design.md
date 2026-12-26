# Anthropic's skills: design

Approved by the owner on 2026-12-26, with the network rule change and the safeguard. The
requirements are F40 in `01-SPEC.md` and S48 in `04-SECURITY.md`; this file records why.

## What the user wants

A person who does not know what a skill is asks for a presentation, a document or anything
else, and Claude is as well equipped for it as it can be. New skills Anthropic publishes
arrive without a release of this app. Skills are installed for the Windows user, as Claude
Code installs them, not per chat or folder.

## What Claude Code already does (observed with 2.1.358)

- An installed skill is chosen by Claude itself from its description. No picking logic is
  needed in the app, and a task with no matching skill is handled by Claude as before.
- `plugin marketplace add anthropics/skills` clones the repository (needs Git). It held 5
  groups with 19 skills, about 2,500 tokens of context in every session.
- `plugin install` and `plugin update` work on a group, at user scope. `marketplace update`
  alone refreshes the list and leaves installed groups as they were.
- Its own auto-update is documented for terminal sessions only, so the app does not rely
  on it.

## Design

1. The new-chat screen offers the skills once. "Add" has Claude Code download the source;
   a Windows dialog then lists the groups and what each does; "Install" installs them.
2. Once a day the app has Claude Code refresh the source and update the installed groups.
3. A group published later is offered, never installed by itself: the app cannot tell from
   a list whether it changes how Claude answers.
4. A group that declares anything besides skills (hooks, servers, commands, agents) is not
   updated by itself either; the Plugins page updates it on a click.
5. A group the user removes stays removed.
6. Without Git the app says so, with where to get it. It installs no software.

Layers: `main/claude/skill-source.ts` owns the commands and their output;
`main/services/skills-service.ts` decides; `main/store/skills-store.ts` keeps the choice.

## Approaches considered

| Way | Why not |
|---|---|
| Ship the skills in the installer | New ones would wait for a release of the app |
| Fetch a skill when a task needs one | The app would have to guess, or give Claude a tool of its own, which is unproven |
| Claude Code's own auto-update | Not documented for the way the app runs Claude Code. It does run for terminal sessions, outside the app's control |
| The app downloads them itself | Its own network code, and a copy into the user's Claude folders |

## Not covered

Python and other programs some skills need: Claude asks to install them, with a card.
Someone signed in with a claude.ai account may already have some of the same skills from
there; Claude then lists both.
