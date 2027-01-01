# Releasing

Which features go in which version is in `docs/NEXT.md`. This is how a version reaches users.

| Step | Who | What |
|---|---|---|
| 1. Build | session | The version's features, each with its tests |
| 2. Test | session | `pnpm gate`, `pnpm test:e2e`, contract tests, and the app tried by hand |
| 3. Security review | session | `commit-security-review` on every code commit; `pnpm audit` |
| 4. Version | session | `version` in `package.json`; move `CHANGELOG.md` entries under `## [X.Y.Z] - date` |
| 5. Push | owner says | Push `main`; the CI workflow must pass |
| 6. Tag | owner says | `git tag vX.Y.Z` on that commit, then `git push origin vX.Y.Z` |
| 7. Draft | GitHub | The Release workflow builds the installer and saves a draft release. For one day any signed-in GitHub user can also download the build from the run's page |
| 8. Try it | owner | Download the draft's installer, install it, use it |
| 9. Publish | owner | "Publish release" on GitHub. Only now is it released |

- A version starting `0.` is marked as a pre-release, for the first few testers.
- A fix after a release is the next patch number (1.0.1).
- A bad release: publish a higher version with the fix. Do not reuse a tag or replace a file.
- `scripts/check-release.mjs` stops the workflow when the tag, the version and the changelog
  disagree.
- The draft also holds `Claude-Code-App-Setup.exe`, a copy of the installer that the
  README's download button points to. The button works only for a published release that is
  not a pre-release. The `v1.0.0` draft was made before this: add the copy by hand before
  publishing it: copy the installer downloaded from the draft (not one built locally),
  and upload `SHA256SUMS.txt` again with a second line for the new name (same hash).
- `SHA256SUMS.txt` shows a download arrived whole. It does not prove who made it; the
  installer is not signed.

In the GitHub repository's settings, the owner should turn on two-step login and protect
tags `v*` so that nobody else can create them.

## Dependency updates

Dependabot (`.github/dependabot.yml`) opens pull requests once a month. It merges nothing.
Handle one by the `manage-dependencies` skill. It does not see SheetJS or the bundled Python.

## Updates (F37)

The installed app finds a new version through `latest.yml` in the newest published release.
The release must hold `latest.yml`, the installer and its `.blockmap`, exactly as the
workflow uploads them: a renamed installer is not found. A draft is not offered; while a tag's release is still a draft, a `0.` version may report a
failed check. Before
publishing, install the previous version and update from it once the draft is published;
for the first release there is nothing to update from.
