# Hand-off

Where the work stands, for the next session, human or AI. Rewritten, not added to, before
every commit that changes something here (`CLAUDE.md` rule 15). History is in `git log` and
`CHANGELOG.md`; the notes in `docs/handoff/` are the records of finished phases.

**Last updated:** 2026-12-25

## Start here

1. `git status -sb` and `git log -5`: is anything uncommitted or not pushed?
2. This file, then `docs/NEXT.md` for the list of work. Take the first item.
3. `CLAUDE.md`: the rules, and which skill to load before which kind of work.

## Where it stands

- Phases 0 to 8 are built, and of Phase 8b the sections (F32). Only phases 0 and 1 are known
  to be accepted by the reviewer. No release yet.
- The chat has been tried with the real Claude Code 2.1.358: resume after a restart, an
  image and a text file, plan mode, Accept edits, two chats, a sub-agent, no connection, and
  a synthetic chat of 2,000 messages. It led to the retry line. The plan card stays plain
  text on purpose (S25).
- Attachment tiles match the desktop app's (captures in
  `docs/reference/screenshots/attachments/`), with click previews for images and text files (none yet for PDF
  and Office, or in a sent message).
- Git hooks in `.githooks/` now refuse commits and pushes that leave documents behind
  (`CLAUDE.md` rule 15). On a clone that has not run `pnpm install` since, run it once.
- Nothing is half done.

## Next

The first item of `docs/NEXT.md` that the owner wants next: PDF and Office previews are
"later", so ask whether to go on to item 2. The owner wants the chat right before anything
else.

## How the owner wants it done

- Keep going from item to item without waiting for them. Ask only for what is theirs to
  decide: a security control, something that cannot be undone, a contradiction in the spec.
- Match the Claude desktop app without being told each gap. The spec changes first.
- Commit locally. Push only when they ask.
- Short, plain words. Say what was not checked.

## Not verified

- `pnpm gate` as a whole since Phase 8b began.
- The new chat parts in dark theme, at 200% zoom and in a small window.
- The installer in `dist/`: it is older than the current code.
