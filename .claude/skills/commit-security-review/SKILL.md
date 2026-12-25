---
name: commit-security-review
description: Use in Claude Code App before every commit that changes code (src/, scripts/, .githooks/, package.json, config files) and before every push.
---

# Commit security review

The writer of a change does not see its holes. Before code is committed, someone who did
not write it looks. `security-controls` is for while you write; this is the check after.

The commit hook refuses code without a `Security-reviewed:` line, and a push checks every
commit it sends. The line records a review that happened. Writing it without one is the
same as `--no-verify`.

## 1. Review

Stage the change, then start a fresh agent (not a fork) with this brief:

> Read-only. Do not load skills, change nothing. Review `git diff --cached` in this
> repository for security and privacy problems; read `docs/04-SECURITY.md` and whatever
> code you need. The change is meant to: `<one sentence>`. Check especially:
> - a setting or permission that is saved but does not reach a process, window or cache
>   that already exists (started ahead, idle and restarted, mid-reply, scheduled);
> - incognito chats: nothing about them may be kept, anywhere;
> - data from the window, a file, the CLI or a plugin used without validation;
> - a path, argument, link or HTML built from such data;
> - anything that could allow a tool without the user's click;
> - credentials, tokens, private names or paths in code, tests, fixtures or messages
>   (the repository is public);
> - new network access, packages or install scripts.
> Report each real problem with its file and a concrete scenario, or say it is clean.

A change of documents or tests alone needs no agent. An amended or re-made commit with new
code needs a new review: the hook cannot tell that the old line is stale.

## 2. Act

- Real finding: write the failing test, fix it, review the new diff again.
- Not real: say why in the hand-over.
- A MUST in `docs/04-SECURITY.md` cannot be met: stop and tell the owner.

Any later warning from an automated review is handled the same way, before pushing.

## 3. Record

Add to the commit message, next to the attribution line:

```
Security-reviewed: fresh agent, 2 findings fixed
Security-reviewed: fresh agent, no findings
```

## Before a push

Every commit being sent has its line, no finding is open, and the push scan in `release`
is clean.
