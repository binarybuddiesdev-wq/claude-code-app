---
name: cli-protocol
description: Use in Claude Code App when changing anything in src/main/claude/, using a new claude.exe argument or message, or when the installed CLI behaves differently after an update.
---

# CLI protocol

`docs/03-CLI-PROTOCOL.md` is the record of what `claude.exe` really does. Load
`security-controls` as well (S18 to S22).

## Order of work

1. Find it in the document. If it is marked Tested for the installed version, use it.
2. If not, observe it first: a tiny contract test in `tests/contract/cli.test.ts` with
   the `haiku` model. Never guess a shape from memory or from another tool.
3. Write what you saw into the document with the CLI version.
4. Save a fixture with paths, user name, session ids and account fields replaced.
5. Then write the converter or argument code, test first.

## Rules

- Only `src/main/claude/` knows flags and message fields. Everything else sees typed
  events from `src/shared/`.
- Unknown message types and fields are ignored, not errors.
- Never add `--dangerously-skip-permissions`, `--allow-dangerously-skip-permissions`,
  `--permission-mode bypassPermissions`, `--bare`, `--system-prompt`, `--settings`,
  `--mcp-config`, `--plugin-dir` or `--plugin-url`.
- User text goes through stdin, never the argument list.
- Never read the credentials file or set an API key, including to debug sign-in.

## Verify

`pnpm check:changed`, then `pnpm test:contract -- tests/contract/cli.test.ts` once. It
costs real quota: do not loop it.
