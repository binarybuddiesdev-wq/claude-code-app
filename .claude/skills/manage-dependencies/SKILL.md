---
name: manage-dependencies
description: Use in Claude Code App before adding, upgrading or removing any package, or touching package.json, pnpm-lock.yaml or pnpm-workspace.yaml. Enforces pnpm only, exact pins, peer-range compatibility, the install-script allow-list, and reviewer approval for new runtime dependencies.
---

# Manage dependencies

## pnpm only

Never run `npm`, `npx` or `yarn`. Use `pnpm add`, `pnpm remove`, `pnpm exec`,
`pnpm dlx`, `pnpm view`. If a `package-lock.json` or `yarn.lock` ever appears, delete it
and find out what created it.

## Before adding a package

1. Is it needed at all? Check the standard library, the platform (Electron, the browser)
   and what is already installed. A few lines of own code beat a dependency.
2. Is it named in `docs/02-ARCHITECTURE.md` §2 or approved by the reviewer?
   - A **runtime** dependency that the documents do not name needs the reviewer's
     written approval first (S45).
   - A **dev** dependency the design clearly implies may be added and justified in the
     hand-off note.
3. Check it: maintained, widely used, a licence compatible with a private tool, no
   install script unless unavoidable.

## Choosing the version

1. `pnpm view <name> version` and its `peerDependencies`.
2. Take the latest stable release. No pre-releases, canaries or `next` tags.
3. Check its peer ranges against what is installed, in both directions. If the latest
   of one tool is outside the supported range of another required tool, pin the newest
   version both support. **Never force a version past a declared peer range** (no
   `overrides`, no `--force`, no disabled peer checks). Record the case in the hand-off
   note and in `docs/02-ARCHITECTURE.md` §2 if it is lasting.
4. Electron must be a currently supported major (S44).

## Installing

- Exact versions only: `pnpm add --save-exact <name>@<version>` (add `-D` for dev). No
  `^` or `~` anywhere in `package.json` (S41).
- Install scripts run only for packages listed under `allowBuilds` in
  `pnpm-workspace.yaml`, with `strictDepBuilds: true` (S42). Adding a package to that
  list needs a one-line reason in the file and in the hand-off note.
- The install must finish with no unmet, missing or overridden peer warning.
- Commit `package.json`, `pnpm-lock.yaml` and `pnpm-workspace.yaml` together, as their
  own commit with scope `deps`, separate from the code that uses the package.
- Other installs use `pnpm install --frozen-lockfile`.

## Upgrading

1. One package, or one tightly coupled group (for example `vite` with `vitest`), at a
   time.
2. Read the release notes between the two versions for breaking changes. A major bump
   needs the reviewer's agreement before installing.
3. After installing, run `pnpm gate` (a dependency change is a repo-wide change), and
   the end-to-end suite when Electron, Vite or Playwright moved.
4. If something breaks, fix it properly or revert the upgrade. Do not pin around a
   break with an override.

## Dependabot pull requests

They follow the rules above: a major version needs the reviewer's agreement, pins stay exact
and CI must pass. The local hooks do not see them, so run the security review on the diff
before merging. `electron-updater` is left out on purpose; SheetJS and `python-runtime.json`
are checked by hand.

## Removing

Remove the package, its config, its imports and its `allowBuilds` entry together, then
run `pnpm gate`.

## At release (Phase 7)

`pnpm audit --prod` must show no high or critical finding (S43).
