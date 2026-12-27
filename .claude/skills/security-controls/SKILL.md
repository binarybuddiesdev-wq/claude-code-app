---
name: security-controls
description: Use before writing or changing code in Claude Code App that touches the Electron window setup, preload, IPC handlers, spawning claude.exe, approval handling, rendering of chat content or links, attachments, storage, logging, dependencies or packaging. Maps each area to the security controls it must keep and the tests that prove them.
---

# Security controls

`docs/04-SECURITY.md` defines the controls. Every MUST is a requirement. This
skill tells you which ones your change is responsible for.

## 1. Find your controls

| You are touching | Controls to re-read and keep |
|---|---|
| `main/security.ts`, window creation, `main/index.ts` | S1 to S9 |
| `preload/`, `shared/ipc.ts` | S14, S16 |
| `main/ipc/` | S15, S16, S17, S24 |
| `main/claude/` (locate, args, env, transport) | S18 to S22 |
| Approval flow, in main or renderer | S23 to S28 |
| Folder picking and trust | S29, S30 |
| `main/attachments/` | S31 to S34 |
| Anything reading files or env near the Claude config | S35 |
| Reading Claude Code's session files, for the import (F34) | S46 |
| Any network-capable API, fonts, images, update or telemetry ideas | S36, S37, S47 |
| `main/store/`, logging, deletion | S38 to S40 |
| Message, markdown, link, image, tool-result rendering | S10 to S13 |
| `package.json`, lockfile, `pnpm-workspace.yaml` | S41 to S45 |
| Packaging config | S6, S7 |

## 2. Rules that hold everywhere

- The renderer supplies IDs. It never supplies an executable, an argument, a working
  directory or a file path to read or write.
- User text reaches `claude.exe` through stdin as JSON, never through the argument list.
- Spawn with an absolute path, an argument array and `shell: false`.
- These arguments never appear in the code: `--dangerously-skip-permissions`,
  `--allow-dangerously-skip-permissions`, `--permission-mode bypassPermissions`,
  `dontAsk`, `--bare`, `--system-prompt`, `--settings`, `--mcp-config`,
  `--plugin-dir`, `--plugin-url`.
- An approval is answered `allow` only by a user click on that request's card. Every
  other ending (timeout, close, crash, delete, quit) is `deny`.
- Never open, read, copy or log the Claude credentials file. Never set an API key.
- The app itself makes no network request except an update on the user's click (S47), and
  opens no listening port.
- Logs hold types, IDs, timings and error codes. Never message text, tool input or
  output, file content or chat file paths.
- Never call `shell.openPath` on anything that came from chat content.

- What changes the user's files (Undo, S51): copy before, never move, so a failure halfway
  loses nothing. Take "what Claude wrote" only from a write that succeeded, when it did: a
  denied call once made a hand edit pass for Claude's. While it runs the chat is busy.

## 3. Prove it

For each control your change implements or could weaken:

1. Write or update the test named for it in `docs/04-SECURITY.md` §5, at the lowest
   level that can prove it (unit before integration before end to end).
2. Add or update its row in `docs/TEST-MAP.md`.
3. Include an attack case, not only the happy path: a malformed payload, a hostile file
   name, an HTML or script string, a `javascript:` link, an answer for an unknown
   request id.

## 4. If a control cannot be met

Stop. Do not weaken it, defer it silently or work around it. Send the reviewer the
control number, what blocks it and what you propose. The owner decides.

## 5. Public repository

The repo is public. Fixtures recorded from the real CLI must have local paths, the
Windows user name, session ids and account or usage fields replaced with neutral values
before they are committed. No email addresses, no employer or other-project names.
