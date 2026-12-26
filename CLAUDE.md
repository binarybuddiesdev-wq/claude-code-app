# Rules for the implementing agent

Read `docs/HANDOFF.md` first: where the work stands and what comes next. Then `README.md`
and every numbered file in `docs/`, in order, before writing code.

## Hard rules

1. **Follow the plan in order.** Build `docs/06-PLAN.md` one phase at a time. A phase is
   done only when every check listed under it passes. Do not start the next phase early.
2. **Security controls are requirements, not suggestions.** Every item in
   `docs/04-SECURITY.md` marked MUST has to be true in the code. If one cannot be met,
   stop and tell the owner; do not work around it.
3. **Never bypass permissions.** The app must never pass `--dangerously-skip-permissions`,
   `--allow-dangerously-skip-permissions` or `--permission-mode bypassPermissions` to
   `claude.exe`, and must never answer an approval request without a click from the user.
4. **Never touch credentials.** Do not read, copy, log or send
   `%USERPROFILE%\.claude\.credentials.json` or any token. Do not set `ANTHROPIC_API_KEY`.
5. **The app makes no network requests of its own, except an update the user asks for.**
   No telemetry, no automatic update check of the app, no remote fonts, images or scripts.
   Only `claude.exe` talks to the network, and "Check for updates" as S47 limits it
   (owner, 2026-12-26). One thing is automatic: once a day the app may have Claude Code
   update Anthropic's skills, after the user agreed to add them, as S48 limits it (owner,
   2026-12-26).
6. **One module owns the CLI protocol.** All knowledge of `claude.exe` arguments and JSON
   message shapes lives in `src/main/claude/`. Nothing else may parse CLI output.
7. **Do not add features that are not in `docs/01-SPEC.md`.** Phase 8 lists the agreed
   later features. Anything else needs the owner's say.
8. **Do not use the Claude or Anthropic logo or Anthropic's fonts.** The owner chose the
   name "Claude Code App" for this personal tool; use that name as plain text only. Match
   layout and behaviour, not branding. Package identifier: `claude-code-app`.

9. **Proper or stop.** No workarounds, hacks or patches. If something cannot be done
   cleanly within `docs/07-CODE-DESIGN.md`, stop and agree a design change with the
   reviewer before writing code. The documents change before the code does.
10. **Every phase is reviewed.** Hand over as `docs/07-CODE-DESIGN.md` §11 describes and
    do not start the next phase until the reviewer accepts the current one.

11. **Tests for everything that can be tested.** Unit, integration, component, contract
    and end-to-end tests as `docs/07-CODE-DESIGN.md` §8.1 requires, written before the
    logic they cover, and recorded in `docs/TEST-MAP.md`. Code without its tests is not
    done.
12. **Run only what the change needs.** Use `pnpm check:changed` while working and before
    commits. Run the full `pnpm gate` once per phase at hand-over. Never paste passing
    logs; report one summary line per check and the text of failures only
    (`docs/07-CODE-DESIGN.md` §8.2).

13. **pnpm only.** Never run `npm`, `npx` or `yarn` in this repo, in commands, scripts,
    documents or CI. Use `pnpm`, `pnpm exec` and `pnpm dlx`. No `package-lock.json`,
    `yarn.lock` or `.yarnrc` may exist. `package.json` pins the pnpm version in
    `packageManager`, and a `preinstall` guard refuses any other package manager
    (`docs/07-CODE-DESIGN.md` §10).

14. **Use the project skills.** The skills in `.claude/skills/` are mandatory at the
    moments in the table below. Load the skill with the Skill tool before the work it
    covers, and name the skills you used in each hand-off note. A skill never overrides
    the documents in `docs/`; if they disagree, the document wins and you tell the
    reviewer.

15. **Nothing goes stale.** Before every commit and every push, even one of the two alone:
    1. the skills the table below asks for were loaded and followed;
    2. every document, skill and rule that describes what changed says what the code now
       does, in the same commit, and `pnpm check:changed` reports `docs: ok`;
    3. `docs/HANDOFF.md` is right for whoever opens the next session, and finished items
       are gone from `docs/NEXT.md`;
    4. anything learned the hard way is in the skill that would have prevented it. A skill
       that is wrong, or was not useful, is corrected or removed.

    Git hooks in `.githooks/` enforce what a script can, and `pnpm install` turns them on:
    - every commit runs the documents check: missing files, features without a test row,
      rows saying "none yet" for a tested feature, line numbers, skills missing from the
      table;
    - a commit that changes code must change a document too, or say why not with a
      `Docs-checked: <reason>` line;
    - a push repeats both for every commit it sends and refuses uncommitted documents.

    Never pass `--no-verify`. The hooks cannot tell whether a sentence is still true: read
    the ones you affected, and write `Docs-checked` only after you have.

16. **No code without a security review.** Before every commit that changes code, and
    before every push, follow the `commit-security-review` skill: a fresh agent reads the
    staged diff, findings are fixed, and the message says so in a `Security-reviewed:`
    line. The hooks of rule 15 refuse a code commit or push without it.

## Project skills

| Before you… | Load |
|---|---|
| write or change TypeScript in `src/` or `scripts/` | `developer` |
| write or change anything in `src/renderer/` | `react-developer` (with `developer`) |
| touch window set-up, preload, IPC, process spawning, approvals, rendering of chat content, attachments, storage, logging or packaging | `security-controls` |
| write or hand over anything the user can see | `ui-quality` |
| add or fix something so it matches the Claude desktop app | `desktop-parity` |
| write or change a test, or look into a failing one | `testing` |
| change anything in `src/main/claude/` or use something new from the CLI | `cli-protocol` |
| build the installer, set a version or push | `release` |
| add, upgrade or remove a package, or edit `package.json`, the lockfile or `pnpm-workspace.yaml` | `manage-dependencies` |
| say a change is done, commit, or hand over a phase | `verify-implementation` |
| commit code or push | `commit-security-review` |
| commit | `git-commit` |
| review a handed-over phase (reviewer session only) | `phase-review` |
| look at, screenshot or control a window on the owner's screen | `screen-control` |

## Working conventions

- `docs/07-CODE-DESIGN.md` is mandatory: layers and dependency rules, ports, error
  handling, renderer state, test strategy, SOLID, lint and naming rules.

- TypeScript strict mode everywhere. No `any` without a comment saying why.
- pnpm, exact dependency versions, lockfile committed.
- Validate every IPC payload in the main process with a zod schema.
- Before coding a phase, write a short task list for it and check it against the spec.
- `pnpm gate` must pass once, at hand-over, before a phase is called done.
- When the CLI behaves differently from `docs/03-CLI-PROTOCOL.md`, update that document
  in the same change and say so in the hand-off note.
- If a spec statement is unclear or contradicts another, ask the owner instead of guessing.
