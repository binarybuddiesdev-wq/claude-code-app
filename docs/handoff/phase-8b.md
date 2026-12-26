# Phase 8b and the 1.0 items: hand-over

Commits: `b490789` to the version commit, on `main`, not pushed.

## Built
- Claude's questions can be answered (F36).
- Faults a new user would meet: menu keys, dialog owner, window titles, narrow zoomed window,
  the line under the box, first-run wording.
- Import of terminal sessions (F34, S46).
- Updates on a click (F37, S47), with `electron-updater` 6.8.11 (owner approved, 2026-12-26).
- README install guide; version 1.0.0.

## Departures from the documents, all written into them
- Rule 5 and S36 now allow one network request: the update the user asks for.
- A terminal session that grows while its chat is open is copied again and the message is
  sent once more by the user (F34).
- The installer's name has no spaces.

## Checked
- `pnpm gate`, `pnpm test:e2e` and the contract tests pass.
- With the real Claude Code 2.1.358 in the window: a question card answered; a made-up
  terminal session imported and continued, and Claude knew what was said in it.
- The reader over the owner's real sessions, counts only.

## Not checked
- An update from a real release: none is published.
- Another PC; a PC where Claude Code was never installed.
- The reviewer's acceptance of the phases since 2.

## Skills used
developer, react-developer, security-controls, testing, cli-protocol, ui-quality,
manage-dependencies, release, verify-implementation, commit-security-review, git-commit.
