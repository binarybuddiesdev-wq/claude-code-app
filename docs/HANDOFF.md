# Hand-off

Where the work stands, for the next session, human or AI. Rewritten, not added to, before
every commit that changes something here (`CLAUDE.md` rule 15). History is in `git log` and
`CHANGELOG.md`; the notes in `docs/handoff/` are the records of finished phases.

**Last updated:** 2026-12-26

## Start here

1. `git status -sb` and `git log -5`: is anything uncommitted or not pushed?
2. This file, then `docs/NEXT.md` for the list of work. Take the first item.
3. `CLAUDE.md`: the rules, and which skill to load before which kind of work.

## Where it stands

- Phases 0 to 8 are built, and all of Phase 8b (F32 to F34). Only phases 0 and 1 are known
  to be accepted by the reviewer. No release yet.
- The chat has been tried with the real Claude Code 2.1.358: resume after a restart, an
  image and a text file, plan mode, Accept edits, two chats, a sub-agent, no connection, and
  a synthetic chat of 2,000 messages. It led to the retry line. The plan card stays plain
  text on purpose (S25).
- Attachment tiles and click previews match the desktop app's (captures in
  `docs/reference/screenshots/attachments/`): image, text, PDF, Word and PowerPoint
  slides, with download. The "+" menu has Upload, Add folder, Plugins (with a Connectors list) and Memory. `docs/NEXT.md` item 1 lists what is left.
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
  2026-12-26; not yet seen with the real Claude Code in the window.

- Anthropic's skills (F40, S48; design in `docs/superpowers/specs/`) were added to 1.0 by
  the owner on 2026-12-26. The real source was added, installed and updated by a contract
  test. Not yet tried: in the owner's own app, a PC without Git, or Claude using one of
  these skills in a chat.

- Version 1.0.0: every 1.0 item in `docs/NEXT.md` is built. All of it is pushed and CI passed
  on 2026-12-26. Not released: tagging, trying the installer and publishing are the owner's
  (`RELEASING.md` steps 5 to 9).

## Next

`docs/NEXT.md`, from the top. The owner asked for work to go on without them.

## How the owner wants it done

- Keep going from item to item without waiting for them. Ask only for what is theirs to
  decide: a security control, something that cannot be undone, a contradiction in the spec.
- Match the Claude desktop app without being told each gap. The spec changes first.
- Commit locally. Push only when they ask.
- Short, plain words. Say what was not checked.

## Not verified

- With the real Claude Code in the window: the changed-files list, the usage meter and
  Claude using one of Anthropic's skills.
- By the owner: answering a question, importing a session, adding the skills.
- A second PC, with or without Git, and an update from a real release.
- The new chat parts at 200% zoom; the skills offer and tab in the light theme, in a small
  window and by keyboard.
- The installer in `dist/`: it is older than the current code.

## Releases

Versions and what 1.0 needs: `docs/NEXT.md`. Steps: `docs/RELEASING.md`. CI (`.github/workflows/`) runs on each
push; the release workflow has not run yet, as no `v*` tag was made.
