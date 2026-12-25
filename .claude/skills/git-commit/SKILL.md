---
name: git-commit
description: Use every time you commit in Claude Code App. Covers the Conventional Commits format and scopes for this repo, staging only your own files, the public-repository checks, the fixed git identity, and the no-push rule.
---

# Git commit

## Before staging

1. The checks for what you changed have passed (`verify-implementation` skill).
2. Nothing is stale (`CLAUDE.md` rule 15): documents, skills, `docs/NEXT.md` and
   `docs/HANDOFF.md` match the code in this same commit.
   Code also needs the `commit-security-review` skill and its `Security-reviewed:` line.
3. Run `git status --short`. Stage only files that belong to this one logical change,
   by path. Never `git add -A` or `git add .`: another session may have files in
   progress in the same working tree.
4. Read `git diff --staged` in full. The repo is **public**. The diff must not contain:
   - a Windows user name or a `C:\Users\<name>` path (use `%USERPROFILE%` or a relative
     path);
   - an email address, an employer name or the name of another project;
   - credentials, tokens, session ids, account or usage identifiers;
   - logs, test output, `.remember/`, `node_modules/`, build output;
   - `package-lock.json`, `yarn.lock` or anything from `npm` or `yarn`.

## The hooks

`.githooks/` (turned on by `pnpm install`) runs the documents check on each commit and
refuses code committed with no document. If nothing needs to change, read what describes
the code first, then add `Docs-checked: <why>` next to the attribution line.

## Identity

The repo has its own git identity (a GitHub no-reply address). Do not change it, do not
pass `--author`, do not set `GIT_AUTHOR_*`. After committing, `git log -1 --format=%ae`
must end in `users.noreply.github.com`. If it does not, stop and tell the reviewer
before doing anything else.

## Message

```
<type>(<scope>): <summary>

<body>

Co-Authored-By: <the model's attribution line>
```

- **type:** `feat`, `fix`, `docs`, `style`, `refactor`, `test`, `chore`, `build`.
- **scope** (optional): `main`, `claude`, `ipc`, `services`, `store`, `attachments`,
  `preload`, `renderer`, `shared`, `security`, `tooling`, `deps`, `e2e`, `docs`,
  `skills`. Leave it out if none fits; do not invent one.
- **summary:** imperative mood, lower-case first letter, no full stop, under 72
  characters.
- **body:** needed when the change is more than trivial. Say what changed and why, not
  how. Wrap at 72 characters. Name the spec items it serves (for example `S23`, `F4`).
- One logical change per commit. A dependency change, a rule change and a feature are
  three commits.

Commit with a quoted heredoc so backticks and `$` are not interpreted:

```bash
git commit -F - -- <paths> <<'EOF'
feat(ipc): add validated handle helper

Validate payloads with zod, reject untrusted senders and wrap every
result. Serves S15 and the error rules in 07 section 6.
EOF
```

## Never

- `--no-verify`, `--amend` on a commit the reviewer has seen, `git push --force`,
  rebase or reset of commits that are already pushed.
- `git push` unless the owner asks; then follow the `release` skill.
- Committing on a red check.

If a hook rejects the commit, fix the cause and make a new commit.
