# Contributing

## Set up

Windows, Node 24 or newer, pnpm 11.15.1, and [Claude Code](https://claude.com/claude-code)
installed and signed in.

```
pnpm install --frozen-lockfile
pnpm dev
```

Use pnpm only; other package managers are refused. The install also turns on the git hooks in
`.githooks/`, which refuse a commit or push that leaves the documents behind.

## Before you write code

Start with [docs/HANDOFF.md](docs/HANDOFF.md), where the work stands. Read [CLAUDE.md](CLAUDE.md) (the rules apply to people too) and the documents in
[docs/](docs/). Features come from [docs/01-SPEC.md](docs/01-SPEC.md): change the spec
first. Security rules in [docs/04-SECURITY.md](docs/04-SECURITY.md) are not negotiable.

The checklists in [.claude/skills/](.claude/skills/) are plain Markdown and worth reading
for the area you touch.

## Checks

| Command              | When                                                                     |
| -------------------- | ------------------------------------------------------------------------ |
| `pnpm check:changed` | before every commit                                                      |
| `pnpm test:e2e`      | when the change touches the window, preload, security or a tested screen |
| `pnpm gate`          | before opening a pull request                                            |
| `pnpm test:contract` | only for CLI protocol changes; it uses your plan quota                   |

Every change with logic has a test, listed in [docs/TEST-MAP.md](docs/TEST-MAP.md).

## Commits and pull requests

[Conventional Commits](https://www.conventionalcommits.org/), one logical change each.
Never commit personal paths, email addresses, account details or screenshots of your own
chats.

Security problems: see [SECURITY.md](SECURITY.md), not a public issue.
