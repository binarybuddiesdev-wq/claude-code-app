---
name: phase-review
description: Use in Claude Code App when reviewing a phase the implementer has handed over, or re-reviewing after fixes. For the reviewer session only. Gives the review order, what to check in each pass, how to verify claims cheaply, and the report format.
---

# Phase review

The reviewer reads the code on disk, not the implementer's description of it. Source:
`docs/07-CODE-DESIGN.md` §11.

## Inputs

The hand-over message (commit range, summary lines, departures), the hand-off note
`docs/handoff/phase-N.md`, `docs/TEST-MAP.md`, and the phase's section of
`docs/06-PLAN.md`.

If the hand-over is incomplete (uncommitted files, no hand-off note, no test map rows),
send it back without reviewing.

## Passes, in order

Stop at the first pass that produces a must-fix that would change later passes.

1. **Scope.** `git diff --stat <base>..<head>`. Every file belongs to this phase.
   Nothing the documents do not call for. Nothing from a later phase.
2. **Public-repo hygiene.** Search the diff for user names, `C:\Users\` paths, email
   addresses, employer or other-project names, tokens, session ids, and foreign
   lockfiles. Check the author email of every commit in the range.
3. **Spec.** Each task and each check listed for the phase is met. Read the code that
   meets it; do not accept the claim.
4. **Security.** Each control the phase covers holds in the code, and its test contains
   an attack case. Search for the forbidden CLI arguments and for
   `dangerouslySetInnerHTML`, `shell.openPath`, `nodeIntegration`, `eval`, `console.`.
5. **Structure.** The import table in `07` §2 holds (confirm the lint boundary rules
   are active by reading the config, not by trusting the green run). Ports are used;
   only `main/index.ts` constructs implementations; no module-level mutable state.
6. **Standards.** `07` §6 errors, §7 renderer state, §10 conventions. Search for `any`,
   `!` assertions, `@ts-`, `eslint-disable`, `as unknown as`, empty `catch`, `.only`,
   `.skip`, `npm `, `npx `, `yarn `.
7. **Tests.** Every row `07` §8.1 requires is in `docs/TEST-MAP.md` and points at a
   real test. Read a sample of tests in full: they assert behaviour through the public
   interface, would fail if the behaviour broke, and include error and boundary cases.
   For one or two important tests, confirm they can fail (reason through, or temporarily
   break the code locally and restore it).
8. **Departures.** Each one in the hand-off note is either accepted (and the documents
   updated) or becomes a must-fix.

## Verifying cheaply

- Run only targeted checks: the tests for the files under review, not the gate. The
  implementer's single hand-over gate run stands unless something looks wrong.
- Never run contract tests as part of a review unless `src/main/claude/` changed and
  the hand-over shows no contract run.
- Do not edit the implementer's code. The reviewer changes documents and skills only.

## Report to the implementer

```
Phase N review: accepted | changes needed

Must fix
1. <file:line> — <what is wrong> — <which rule: S15, 07 §6, F4…> — <what done looks like>

Suggestions
1. <file:line> — <what and why>

Checked and fine: <one line per pass>
Not checked: <anything skipped and why>
```

- A must-fix names the rule it breaks. A preference is a suggestion.
- Rank by impact. Say what is right as well as what is wrong, briefly.
- The phase is accepted when no must-fix remains. Then tell the owner in a short
  summary, and push if the owner has asked for pushes after review.

## Re-review

Check only the fix commits and anything they could affect. Confirm each must-fix by
reading the changed code. Do not reopen accepted points unless a fix broke them.
