---
name: release
description: Use in Claude Code App when building the Windows installer, preparing a version, or pushing commits to the public repository.
---

# Release

## Build the installer

1. Working tree clean, `pnpm gate` and `pnpm test:e2e` green on this commit.
2. Close the installed app and any `pnpm dev` you started (they lock files in `dist/`).
3. `pnpm package`. It rebuilds `out/` first, which matters: the e2e build left there
   contains the scripted fake.
4. Check the fake is gone: `grep -rl "sample-plugin" out/` must print nothing.
5. The installer is `dist/Claude-Code-App-Setup-<version>.exe`, with `latest.yml` and a
   `.blockmap` for updates (F37). It is not signed.

Audit: `pnpm audit --prod` leaves out libraries bundled from `devDependencies` (the file
preview ones among them), so read the full `pnpm audit` too and look for their names.

## Before a push

Push only when the owner asks. The repository is public.

Follow `commit-security-review` for what will be sent. Check rule 15 of `CLAUDE.md` once more for all the commits together: `node
scripts/check-docs.mjs` prints nothing, and `docs/HANDOFF.md` is right for the next session.

1. Scan every commit that will go, not only the last one:

   ```bash
   git log -p origin/main..HEAD | grep -niE "^\+.*(users[\\/]+[a-z]|@[a-z0-9-]+\.(com|in|io))"
   git log origin/main..HEAD --format='%ae %ce' | sort -u
   ```

   Read each hit. Add your own name and employer to the pattern on the command line,
   never to a file. Author addresses must end in `users.noreply.github.com`.
2. The pre-push hook runs `node scripts/check-ci-like.mjs` (about six minutes; app windows
   open; it checks the
   current commit). CI has no ignored files, no Claude Code and a slower machine, and a push has
   failed on each. When CI fails on something this did not catch, teach the script that
   difference in the same fix.
3. `git push` without `--force` or `--no-verify`; the pre-push hook checks the documents. If it is rejected, stop and tell the owner.

## Publishing a version

Follow `docs/RELEASING.md`: a `v*` tag makes a draft release; only the owner publishes it.

## Version

Set `version` in `package.json` and move the `CHANGELOG.md` entries under that number in
the same commit.
