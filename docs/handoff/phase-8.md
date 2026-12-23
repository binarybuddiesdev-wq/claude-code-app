# Phase 8 · Desktop parity

Asked for by the owner on 2026-12-23. Phases 2 to 7 are not yet reviewed.

## Tasks

- [x] F14 to F17: navigation, pin, archive, all chats, search panel
- [x] F18, F22: title menu, message time, send again and edit, add menu. Claude Code cannot
      rewind a session, so "edit" and "send again" add a new message.
- [x] F19: local projects
- [x] F20: plugins page
- [x] F21: scheduled messages

## Notes

Meetings, Artifacts, Explore, sharing, voice and the account menu are claude.ai
services; the app talks only to `claude.exe`, so they are not built.

## Result (2026-12-23)

- `pnpm gate`: ok, 738 tests. End to end: 26 passed. Start-up script 579 KB of the 600 KB budget.
- Seen in the real app with Claude Code: the plugins page, project instructions followed, a
  scheduled "Run now" answered.
- Seen with the scripted CLI only: the other screens, and 720 × 520 in the light theme.
- Not checked: 200 % zoom, a keyboard-only pass, a timed (not "Run now") run in the real app,
  project instructions after a resumed chat, contract tests, installing the built installer.
- For the reviewer: the run of `plugin list --json` is a second way of starting `claude.exe`
  besides the chat transport; `appendSystemPrompt` goes over the input stream, not as an
  argument.

## Plugins page rework (2026-12-23)

The owner asked for changes to be possible and the page to be fast. Real app: saved lists in
under 1 s; the first ever open about 10 s for plugins and 45 s for connectors and skills, which
is Claude Code's own time. Enable, disable, update, install, uninstall and `mcp remove` were
run by hand in a throwaway configuration, not through the page. Sign-in was not tried.
