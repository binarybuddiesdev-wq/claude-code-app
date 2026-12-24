# Security

## Reporting a problem

Do not open a public issue. Use **Security → Report a vulnerability** on the GitHub
repository, which opens a private advisory. Include the steps to reproduce and what an
attacker gains. Leave out tokens, chat content and personal paths.

Only the latest `main` is supported.

## What the app promises

The full threat model and controls are in [docs/04-SECURITY.md](docs/04-SECURITY.md).

- It never skips Claude Code's permission checks, and never answers an approval request
  without your click.
- It never reads your Claude credentials.
- It makes no network requests of its own; only `claude.exe` talks to the network.
- Chats are stored on your PC, **unencrypted**.
- The installer is **not signed**.
