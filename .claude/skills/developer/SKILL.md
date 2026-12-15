---
name: developer
description: Use before writing or changing any TypeScript in src/ or scripts/ of Claude Code App (main process, preload, shared, tooling). Gives the order of work, the layer rules, the error and naming rules, and the checks to pass before saying a change is done.
---

# Developer

The rules live in `docs/07-CODE-DESIGN.md`. This skill is the order to apply them in.
If this skill and that document disagree, the document wins; tell the reviewer.

## 1. Before writing

1. Name the plan phase and the spec items (F, A, S numbers) the change serves. If you
   cannot name one, the change is out of scope: stop and ask the reviewer.
2. Find the file's layer in `07` §2 and §3. Read what it may and may not import.
3. Search for an existing function, type or port that already does the job. Extend it
   only if it stays one responsibility; never write a second definition of the same
   thing.
4. If the change touches IPC, process spawning, approvals, rendering of chat content,
   attachments or storage, load the `security-controls` skill now.
5. If the change touches `src/renderer/`, load the `react-developer` skill.

## 2. While writing

- **Test first for logic.** Write the failing test, see it fail for the right reason,
  then write the code (`07` §8, §8.1).
- **Effects at the edges.** Parsing, validation, state transitions and formatting are
  pure functions. Processes, files, Electron and time sit behind the ports in
  `src/main/ports.ts`.
- **Dependencies arrive by constructor.** No module-level mutable state, no singletons.
  Only `src/main/index.ts` calls `new` on an implementation.
- **Expected failures are `Result` values** with an `AppErrorCode`. Throw only for
  programming mistakes. No empty `catch`, no catch-log-continue without a stated reason.
- **Schema is the type.** Define the zod schema, derive the type with `z.infer`.
- **Exhaustive switches** on unions, with a `never` check.
- **Only `src/main/claude/`** may mention a CLI flag or a CLI message field.
- **Names say the purpose.** Files `kebab-case.ts`; types `PascalCase`; functions and
  variables `camelCase`; booleans read as statements (`isPending`). No abbreviations
  beyond `id`, `ipc`, `ui`, `url`.
- **Comments say why**, in one line, and each port method carries a one-line contract.
- **Size guides:** a function near 40 lines or a file near 250 is a prompt to split.

## 3. Never, without the reviewer's written agreement

`any`, non-null `!`, `@ts-ignore`, `@ts-expect-error`, `eslint-disable`,
`as unknown as`, a timer used to hide a race, a retry that hides an error, a skipped or
`.only` test, a new runtime dependency, a new file or feature the documents do not call
for, `npm`, `npx` or `yarn`.

## 4. Proper or stop

When the clean solution does not fit the design, do not patch around it. Stop, write
down the problem and the design change you propose, and send it to the reviewer. The
documents change first, then the code.

## 5. Before saying a change is done

1. Every new branch, error result, state transition and IPC channel has its test, and
   `docs/TEST-MAP.md` has its row.
2. `pnpm check:changed` passes (see the `verify-implementation` skill).
3. No path with a user name, no email, no local machine detail in code, fixtures or
   test output that will be committed. The repo is public.
4. Commit with the `git-commit` skill.

Report in one line per check. Say what you did not test and why.
