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
- `SHA256SUMS.txt` shows a download arrived whole. It does not prove who made it; the
  installer is not signed.

In the GitHub repository's settings, the owner should turn on two-step login and protect
tags `v*` so that nobody else can create them.

Not done yet: the app cannot check for updates (`docs/NEXT.md` section 7).
