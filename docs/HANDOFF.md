# Hand-off

Where the work stands, for the next session, human or AI. Rewritten, not added to, before
every commit that changes something here (`CLAUDE.md` rule 15). History is in `git log` and
`CHANGELOG.md`; the notes in `docs/handoff/` are the records of finished phases.

**Last updated:** 2027-01-01

## Start here

1. `git status -sb` and `git log -5`: is anything uncommitted or not pushed?
2. This file, then `docs/NEXT.md` for the list of work. Take the first item.
3. `CLAUDE.md`: the rules, and which skill to load before which kind of work.

## Where it stands

- Phases 0 to 8 are built, and all of Phase 8b (F32 to F34). Only phases 0 and 1 are known
  to be accepted by the reviewer.
- The chat has been tried with the real Claude Code 2.1.358: resume after a restart, an
  image and a text file, plan mode, Accept edits, two chats, a sub-agent, no connection, and
  a synthetic chat of 2,000 messages. It led to the retry line. The plan card stays plain
  text on purpose (S25).
- Attachment tiles and click previews match the desktop app's (captures in
  `docs/reference/screenshots/attachments/`): image, text, PDF, Word and PowerPoint
  slides, with download. The "+" menu has Upload, Add folder, Plugins (with a Connectors list that switches each one, F22) and Memory. PDF words can be selected and searched, and grouped slide charts show their labels.
- Git hooks in `.githooks/` now refuse commits and pushes that leave documents behind
  (`CLAUDE.md` rule 15). Code commits also need a security review by a fresh agent and a
  `Security-reviewed:` line (rule 16, `commit-security-review` skill). On a clone that has not run `pnpm install` since, run it once.
- New chats no longer wait for plugin scripts: 2 processes wait ready (02 §3), and a new
  time stamp of the user's setup replaces them and the kept plugin lists.
- The approval card, diff, tool steps, tables, code blocks and reply font now match the
  desktop app's (captures in `docs/reference/screenshots/chat/`), seen with the real Claude
  Code in light and dark, maximised.

- Since then: a sent message's files open previews from the chat's copy, checked against a
  record made on send (S33); and "Edit sidebar" (F33) is built. The task-list panel is
  blocked: see `docs/NEXT.md`.

- Claude's questions can be answered (F36): a card like the desktop app's (captures
  `chat/question-*`). Seen in both themes; answered with the real Claude Code in the window
  (`docs/handoff/phase-8b.md`).

- Terminal sessions can be imported (F34, `main/claude/terminal-sessions.ts`). Its reader was
  run over the owner's real sessions for counts only: all read, listing about 2 s.

- "Check for updates" (F37, S47) is built with `electron-updater`. The installer and
  `latest.yml` were built and the packaged app starts; no update has been done from a real
  release, because none is published.

- Changed files (F38) and the usage meter (F39) were added to 1.0 by the owner on
  2026-12-26; both seen with the real Claude Code in the window that day.

- Anthropic's skills (F40, S48; design in `docs/superpowers/specs/`) were added to 1.0 by
  the owner on 2026-12-26. The real source was added, installed and updated by a contract
  test. Claude used one in a chat to make a PowerPoint. Not yet tried: in the owner's own
  app or a PC without Git.

- Files Claude makes (F41, S49, S50; 2026-12-27, the owner holds the release for it):
  documents that appear in the chat's folder get a card and open beside the chat by
  themselves; PDF, Word, Excel, PowerPoint and CSV are previewed; "Open in Word" and the
  like (S13's one exception, the owner's word), "Save as", "Show in Explorer". The installer
  brings Python 3.14 with the document libraries (`scripts/fetch-python.mjs`, pinned in
  `python-runtime.json`; `pnpm fetch:python` once to have it while developing), and every
  chat is told its path. Excel is read by SheetJS from its own site (S41). Run with the
  real Claude Code (Sonnet, Medium, Auto): the bundled Python was used every time; Word 37
  and 86 s, after 215 s while Claude still checked files through Office, which also left a
  hidden Excel running. PowerPoint (121 s) and Excel (97 s) were timed before that change.
  Not tried: a PC without Office (the installed app was tried on 2027-01-01, above).

- Added for 1.0 on 2026-12-27 (owner): connector switches (F22), PDF select and search, find
  in chat (F42), export (F43), chat keys and the shortcut list (F44), files after "@" (F45),
  unsent files kept with their chat, chat menu icons. Each was tested with the scripted
  Claude Code and reviewed for security. With the real one: the connector switch request
  and `@"path"`. Not tried by hand in the running app.

- Version 1.0.0 also holds "Open in editor" (F46), text files beside the chat (F47),
  environment and outputs (F48) and Undo (F49, S51): the owner counts them as version 1
  (2026-12-27). Not tried by hand: the editor buttons (no editor was started) and Undo on a real project.

- **Version 1.0.0 is released** (published 2027-01-01, at the owner's word, before the installer
  was tried). The owner then installed it and passed 13 checks the same day: updates check,
  chat, trust, deny and allow, Undo, Stop, Word and Excel, attachments, "@", find and keys,
  opening files, closing with a card waiting, and reopening. One fault, fixed since and not released: no line numbers on an edit's changes.
- Since the tag: Dependabot and the README's download button. Its first updates are merged
  (`diff` 10, Electron 45.8.2 and four other libraries; CI passed on `main`), not yet tried in a
  built installer. `@types/node` 26 was closed. Electron 45.8.3 is newer: take it before the
  next release.
- Open for the owner: try the installer; private vulnerability reporting is off although
  `SECURITY.md` relies on it. There is no 1.0.1: fixes go into the next version (owner).

## Next

`docs/NEXT.md`, from the top. The owner asked for work to go on without them.

## How the owner wants it done

- Keep going from item to item without waiting for them. Ask only for what is theirs to
  decide: a security control, something that cannot be undone, a contradiction in the spec.
- Match the Claude desktop app without being told each gap. The spec changes first.
- Commit locally. Push only when they ask.
- Short, plain words. Say what was not checked.

## Not verified

- By the owner: answering a question, importing a session, adding the skills.
- A second PC, with or without Git, and an update from one release to a newer one.
- The new chat parts at 200% zoom; the skills offer and tab in the light theme, in a small
  window and by keyboard.
- The installer in `dist/`: it is older than the current code.
- Export, the environment panel (F48) and connector switches in the installed app; export opened
  in a markdown viewer.

## Releases

Versions and what 1.0 needs: `docs/NEXT.md`. Steps: `docs/RELEASING.md`. CI (`.github/workflows/`) runs on each
push; the release workflow ran for `v1.0.0` and passed.
