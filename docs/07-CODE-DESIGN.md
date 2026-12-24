# 07 · Code design and engineering standards

`02-ARCHITECTURE.md` says what the parts are. This document says how the code is
structured inside them, which module may depend on which, the interfaces between them,
and the standards every change must meet. Where the two documents overlap, this one is
the authority for code structure.

## 1. Principles

1. **Proper or stop.** No workarounds, hacks or patches around a problem. If something
   cannot be done cleanly within this design, stop, describe the problem to the
   reviewer, and agree a design change first. The design changes in the documents
   before it changes in the code.
2. **SOLID, applied concretely** (see §9 for how each letter maps to this codebase).
3. **Smallest design that meets the spec.** No abstraction without two real uses or a
   test seam that this document names. No speculative options, config or layers.
4. **Effects at the edges.** Pure logic (parsing, state transitions, validation,
   formatting) is separated from effects (process, file system, Electron, time) so it
   can be unit tested without mocks of Node or Electron.
5. **Explicit over implicit.** No module-level mutable state, no singletons, no hidden
   globals. Everything a class needs arrives through its constructor.

## 2. Layers and the dependency rule

```
renderer ──(window.claudeCodeApp, typed)──► preload ──(ipc channels)──► main/ipc
                                                                          │
                                                                          ▼
                                                                    main/services
                                                                          │ depends on ports only
                                                                          ▼
                                                                     main/ports.ts
                                                                          ▲ implemented by
                                       main/claude   main/store   main/attachments   main/platform
```

`src/shared` sits under everything and depends on nothing but zod.

| Module | May import | Must not import |
|---|---|---|
| `shared/` | zod | anything else in `src/` |
| `renderer/` | `shared/`, React, UI libraries | `main/`, `preload/`, Node, Electron |
| `preload/` | `shared/`, `electron` (`contextBridge`, `ipcRenderer`, `webUtils`) | `main/`, `renderer/` |
| `main/ipc/` | `shared/`, `main/services/`, Electron IPC | `main/claude/`, `main/store/`, `main/attachments/`, `node:fs`, `node:child_process` |
| `main/services/` | `shared/`, `main/ports.ts` | Electron, `node:fs`, `node:child_process`, any implementation module |
| `main/claude/`, `main/store/`, `main/attachments/`, `main/platform/` | `shared/`, `main/ports.ts`, Node | each other, `main/services/`, `main/ipc/` |
| `main/index.ts` (composition root) | everything in `main/` | — |

- Only `main/claude/` may import `main/claude/protocol.ts` or mention a CLI flag or CLI
  message field.
- Only `main/platform/` and `main/index.ts`/`main/security.ts` may import `electron`
  in the main process (`main/ipc/` may import the IPC types it needs).
- These rules are enforced by ESLint (§10), not by convention.

## 3. Source layout

```
src/
  shared/
    ipc.ts            channel names, request/response zod schemas, the Api type
    chat.ts           Chat, ChatEvent, Attachment, PermissionMode, ModelChoice (+ schemas)
    errors.ts         AppErrorCode, AppError, Result<T>
    preferences.ts  sections.ts  chat-link.ts
  main/
    index.ts          composition root: builds every object, wires them, starts the app
    security.ts       window options, CSP, navigation and permission blocks
    ports.ts          the interfaces in §4
    ipc/
      register.ts     one generic `handle(channel, schema, fn)` helper (validation, sender
                      check, Result wrapping) used by every handler
                      then one file per channel group: chats, folders, projects, plugins, ...
    services/         one per area: chat, folder, project, schedule, section, health, data;
                      chat-history.ts and next-run.ts are pure
    claude/
      locate.ts       implements ClaudeLocator
      args.ts         pure: builds argv
      env.ts          pure: builds the child environment
      line-reader.ts  pure: bytes → complete lines
      protocol.ts     zod schemas + pure converters: CLI message → ChatEvent[]
      always-allow.ts pure: what "Always allow" may change
      transport.ts    implements ProcessTransport with node:child_process
      session.ts      implements ChatSession on top of a ProcessTransport
      catalog-request.ts  asks a running session for its models and commands
      inventory.ts    plugins, connectors, skills and usage, asked and kept
      manager.ts      implements SessionManager (idle and limit rules)
    store/            json-file.ts, in-turn.ts, workspace.ts, plugin-cache.ts and one store
                      per kind of data: chat, folder, project, schedule, section, settings
    attachments/      files.ts implements the attachment port; image-type.ts, safe-name.ts
                      and plugin-icon.ts check what comes in
    platform/         thin wrappers that implement ports: dialogs, shell, clock, logger,
                      tray, notify, background, chat-windows, thumbnail, files
  preload/
    index.ts          builds the Api object from shared/ipc.ts and exposes it
  renderer/
    main.tsx  index.html
    app/              App shell, chat screen, error boundary, lazy pages, single-key shortcuts
    features/
      sidebar/  chat/  chats/  composer/  approvals/  folders/  settings/  health/
      plugins/  projects/  scheduled/  search/
                      each: its components, pure helpers and styles
    ui/               small shared parts: Menu, Dialog, CopyButton, icons
    stores/           app-store.ts (state and actions), apply-event.ts (the pure reducer),
                      plugin-store.ts, create-store.ts and pure helpers: drafts, queue,
                      navigation, app-commands, catalog-cache
    api.ts            the single place that reads window.claudeCodeApp
    styles/           tokens.css, base.css
tests/
  unit/  component/  contract/  e2e/  fakes/
spikes/               throwaway protocol scripts, for reference only
scripts/
  changed-files.mjs   pure: parse git status, pick files and projects, spot repo-wide config
  check-changed.mjs   effects: runs git and the tools on what changed-files selects
  check-docs.mjs      finds documents and skills that no longer match the repository
  make-icon.mjs       draws the app icon
  require-pnpm.mjs    preinstall guard (pure exported decision + guarded main)
tsconfig.base.json    the compiler flags from §10, written once
tsconfig.shared.json  tsconfig.node.json  tsconfig.web.json  tsconfig.e2e.json
tsconfig.json         references the four projects
```

`tsconfig.e2e.json` exists because Playwright specs need both DOM and Node types, and
neither may leak into the other projects.

## 4. Ports (interfaces in `main/ports.ts`)

Signatures show intent; exact parameter types come from `shared/`. All async functions
that can fail in an expected way return `Promise<Result<T>>` (§6).

```ts
interface ClaudeLocator {
  locate(): Promise<Result<{ path: string; version: string }>>;
}

/** One running claude.exe. Knows bytes and lines, nothing about meaning. */
interface ProcessTransport {
  write(line: string): void;
  onLine(listener: (line: string) => void): void;
  onStderr(listener: (text: string) => void): void;
  onExit(listener: (info: { code: number | null; signal: string | null }) => void): void;
  kill(): Promise<void>;
}
type TransportFactory = (start: SessionStart) => ProcessTransport;

/** One chat's live conversation with Claude Code. */
interface ChatSession {
  readonly state: SessionState;                 // 02-ARCHITECTURE §7
  send(message: OutgoingMessage): Result<void>;
  stop(): void;
  setMode(mode: PermissionMode): void;
  setModel(model: ModelChoice): void;
  answerApproval(requestId: string, decision: ApprovalDecision): Result<void>;
  onEvent(listener: (event: ChatEvent) => void): void;
  dispose(): Promise<void>;                     // denies open approvals, kills the process
}

interface SessionManager {
  acquire(chat: Chat): ChatSession;             // existing or new; applies the limit rule
  find(chatId: string): ChatSession | undefined;
  release(chatId: string): Promise<void>;
  disposeAll(): Promise<void>;
}

interface ChatStore {
  list(): Promise<Chat[]>;
  get(chatId: string): Promise<Result<Chat>>;
  create(input: NewChat): Promise<Chat>;
  update(chatId: string, patch: ChatPatch): Promise<Result<Chat>>;
  delete(chatId: string): Promise<Result<void>>;
  appendEvent(chatId: string, event: StoredChatEvent): Promise<void>;
  readEvents(chatId: string): Promise<Result<StoredChatEvent[]>>;
  search(query: string): Promise<ChatSearchHit[]>;
}

interface FolderStore   { list; get; upsert; setTrusted }          // same style
interface SettingsStore { get(): Promise<Settings>; set(patch): Promise<Settings> }

interface AttachmentService {
  add(chatId: string, source: AttachmentSource): Promise<Result<Attachment>>;
  remove(chatId: string, attachmentId: string): Promise<Result<void>>;
  resolveForSend(chatId: string, ids: string[]): Promise<Result<ResolvedAttachment[]>>;
  folderFor(chatId: string): string;
}

interface Dialogs  { pickFolder(): Promise<string | null>; pickFiles(): Promise<string[]> }
interface Workspace { ensure(): Promise<Result<string>> }          // the folder for chats with none
interface Shell    { openExternal(url: URL): Promise<void>; openDataFolder(): Promise<void> }
interface Clock    { now(): Date; setTimer(ms: number, fn: () => void): Cancel }
interface Logger   { debug; info; warn; error }    // structured, no chat content (S39)
interface EventSink { emit(chatId: string, event: ChatEvent): void }   // to the renderer
```

Rules for ports:

- A service receives ports through its constructor and never constructs an
  implementation.
- `main/index.ts` is the only place that calls `new` on implementations.
- Adding a method to a port needs a real caller. Do not widen ports "for later".
- `session.ts` depends on `ProcessTransport`, `Clock` and `Logger` only. This is the
  seam that lets the whole protocol state machine be unit tested with a fake transport.

## 5. Data flow for the main cases

**Send a message.** renderer `api.chats.send` → `ipc/chats.ts` validates → `ChatService.send`:
load chat (`ChatStore`), resolve attachments (`AttachmentService`), `SessionManager.acquire`,
`session.send`. `ChatService` subscribes once per session: every `ChatEvent` goes to
`ChatStore.appendEvent` (if it is a stored kind) and to `EventSink.emit`.

**Approval.** `session` turns `can_use_tool` into an `approval_request` event and holds
the request id. renderer shows the card → `api.approvals.answer` → `ApprovalService` →
`session.answerApproval`, which checks the id is pending, writes the control response
and emits `approval_answer`.

**Open a chat.** `ChatService.open` returns chat metadata and stored events. No process
starts until the next send.

The persisted event and the event sent to the UI are the same object, so what is on
screen and what is on disk cannot drift.

## 6. Errors

- `shared/errors.ts` defines `AppErrorCode` (a closed string union such as
  `CLAUDE_NOT_FOUND`, `CLAUDE_NOT_LOGGED_IN`, `SESSION_LOST`, `SESSION_BUSY`,
  `FOLDER_NOT_TRUSTED`, `ATTACHMENT_TOO_LARGE`, `ATTACHMENT_BAD_TYPE`,
  `ATTACHMENT_LIMIT`, `NOT_FOUND`, `INVALID_REQUEST`, `UNTRUSTED_SENDER`, `IO_ERROR`,
  `CHANGE_FAILED`,
  `INTERNAL`),
  `AppError { code; message; detail? }` and
  `Result<T> = { ok: true; value: T } | { ok: false; error: AppError }`.
- **Expected failures are values.** Anything the user can cause or the environment can
  cause (missing file, bad input, CLI not installed, session gone) is returned as a
  `Result`, never thrown.
- **Exceptions are for bugs.** A thrown error means a programming mistake. It is caught
  in exactly two places: the `handle` helper in `ipc/register.ts` (logs it, returns
  `INTERNAL`) and the top-level handlers in `main/index.ts`.
- **Nothing crosses IPC as an exception.** Every IPC function resolves to a `Result`.
- **No silent failure.** No empty `catch`. No `catch` that only logs and continues,
  unless the comment beside it states why continuing is correct.
- **Errors during a turn** become `turn_end` or `notice` events so they are stored and
  shown in the conversation.
- The renderer maps each `AppErrorCode` to user wording in one file,
  `renderer/features/health/error-messages.ts`. Raw `message` text is for logs.
- The renderer has one React error boundary around the app and one around each chat
  view, so a rendering bug in one message cannot blank the window.

## 7. Renderer state

No state library. One small helper and three stores.

- `stores/create-store.ts`: about 20 lines. Holds a value, `getState`, `setState`,
  `subscribe`. Components read with React's `useSyncExternalStore` through selector
  hooks, so a component re-renders only when the slice it selects changes.
- `chat-list-store`: the sidebar's chats and search state.
- `chat-store`: one instance per open chat, created on open and dropped on close. Its
  state is built by a **pure reducer** `applyEvent(state, ChatEvent) → state`. The same
  reducer builds the view from stored events on open and from live events while
  running. This is the only place that knows how events become messages, steps and
  cards.
- `settings-store`: settings and theme.
- Streaming text deltas update only the streaming message's text. The message list is
  keyed by message id so finished messages do not re-render. Deltas are batched per
  animation frame.
- Components never call `window.claudeCodeApp`. They call functions in `renderer/api.ts`
  or store actions. Stores get the api object through their constructor so tests pass a
  fake.
- Local UI state (menu open, input text, hover) stays in component state.

## 8. Tests

| Level | Tool | What it covers | What is faked |
|---|---|---|---|
| Unit | Vitest, node | `args`, `env`, `line-reader`, `protocol` converters, `validate`, `session` state machine, `manager` rules, services, stores (in a temp folder), `applyEvent` reducer | `ProcessTransport`, `Clock`, `Logger` and other ports via the hand-written fakes in `tests/fakes/` |
| Integration | Vitest, node | Real modules working together: IPC handler → service → real store in a temp folder; `ChatService` + real `session` + real `protocol` + fake transport replaying recorded CLI lines; attachment service on a real temp folder | Only the outermost edges: `ProcessTransport`, `Dialogs`, `Shell`, `Clock`, Electron's `ipcMain` |
| Component | Vitest, jsdom, Testing Library | Message rendering and markdown safety, ApprovalCard rules (focus, delay, no Enter), Composer, Sidebar | `renderer/api.ts` |
| Contract | Vitest, real `claude.exe` | Every message shape in `03-CLI-PROTOCOL.md` | Nothing. Runs on demand, tiny prompts, `haiku` |
| End to end | Playwright for Electron | The acceptance criteria and the security tests in `04-SECURITY.md` §5 | `TransportFactory`, replaced by a scripted fake (see below) |

- **Fakes, not mocking frameworks.** Each port has one hand-written fake in
  `tests/fakes/` that behaves like the real thing in memory. No `vi.mock` of Node or
  Electron modules; if a unit seems to need it, the code under test is reaching past a
  port and must be restructured.
- **The fake transport** replays recorded CLI lines from fixture files and records what
  was written to it. Fixtures are captured from real runs in the contract tests, with
  content reduced to harmless text.
- **End-to-end seam.** The e2e build swaps `TransportFactory` for the scripted fake
  through a compile-time constant (`__E2E__`, set by the build config). There is no
  run-time switch, environment variable or argument that enables it. A Phase 7 test
  asserts the packaged build does not contain the fake.
- **Test first for logic.** Write the failing test before the code for every pure
  module, the session state machine, the services and the reducer.
- **Coverage.** At least 90% of lines in `main/claude/`, `main/services/`,
  `main/attachments/` and `renderer/stores/`. No global threshold; UI layout
  code is judged against screenshots, not coverage.
- Every bug fix comes with a test that failed before the fix.

- **Wait for the event, not for a time.** A test awaits the promise or the element that
  says something happened. It does not poll with a deadline for work that goes through
  files or processes, and a page loaded on first use is awaited.
- **One worker for each physical core** (`maxWorkers` in `vitest.config.ts`). With one for
  each logical processor, tests that write files or start processes ran two to three times
  slower and crossed the 5 s limit on a busy PC.

### 8.1 What must have tests (mandatory)

Code without its tests is not done and will not pass review. "Wherever possible" means
everything below; the only exemptions are listed at the end.

| Thing | Required tests |
|---|---|
| Every source file that contains logic (a branch, a loop, a parser, a state change, a validation) | A unit test file beside its name in `tests/unit/`, covering the normal path, every branch, the boundary values and every error result |
| Every `AppErrorCode` | At least one test that produces it |
| Every `ChatEvent` kind | A converter test (CLI message → event) and a reducer test (event → view state) |
| Every state in the session state machine, and every transition | A unit test, including the illegal transitions being rejected |
| Every port method of every service and store | A unit test of the caller with a fake, and an integration test with the real implementation |
| Every IPC channel | An integration test with a valid payload, a malformed payload, and an untrusted sender |
| Every React component with behaviour (anything beyond layout) | A component test of what the user can do and see |
| Every spec feature F1 to F13 and every acceptance criterion A1 to A10 that can be automated | At least one end-to-end test |
| Every control in `04-SECURITY.md` that can be automated | A test at the lowest level that can prove it, as listed in `04-SECURITY.md` §5 |
| Every CLI message shape in `03-CLI-PROTOCOL.md` | A contract test against the real CLI, and a recorded fixture used by the unit and integration tests |

Rules:

- Tests check behaviour through the public interface. They do not reach into private
  state or assert on how the code is written.
- Each test has one reason to fail and a name that states the behaviour
  (`denies the request when the window closes`).
- No test depends on another test, on the clock, on the network, or on run order. Time
  comes from the fake `Clock`.
- No skipped, commented-out or `.only` tests in a commit. A lint rule enforces this.
- A test that fails intermittently is a bug to be fixed, never retried or muted.
- **Traceability:** `docs/TEST-MAP.md` lists every F, A, S, error code, event kind and IPC
  channel with the test file that covers it. The implementer updates it in the same
  commit as the code. A row with no test names the reason. The reviewer checks it.

Exemptions, each to be named in the hand-off note: type-only files, the composition
root `main/index.ts` (covered by end-to-end tests), CSS, and components that are layout
only (judged against screenshots). Controls that cannot be automated get a written
manual step in `docs/SECURITY-CHECK.md`.

### 8.2 Run only what the change needs

Running everything on every change wastes time and tokens. Run the narrowest check that
covers the change, and the full gate once per phase.

| When | What to run |
|---|---|
| While working on a change | `pnpm check:changed` |
| Before each commit | `pnpm check:changed` |
| After changing anything in `src/main/claude/` | also `pnpm test:contract -- <the affected test file>` |
| After changing a feature with end-to-end tests | also `pnpm test:e2e -- <that feature's spec file>` |
| At phase hand-over | `pnpm gate` once, plus the end-to-end specs for that phase's features |
| After a review fix | `pnpm check:changed` only; the reviewer asks for a full gate if the fix is wide |
| Phase 7 | the complete end-to-end and contract suites once |

`pnpm check:changed` (`scripts/check-changed.mjs`) works on the files changed since the
last commit, staged, unstaged and untracked:

1. `prettier --check` on those files only.
2. `scripts/check-docs.mjs`, always over all documents and skills: files they name exist,
   every feature has a test row, every skill is in the table of `CLAUDE.md`.
3. `eslint --cache` on those files only.
4. Type-check only the TypeScript projects that contain a changed file. The repo uses
   project references (`tsconfig.node.json`, `tsconfig.web.json`, `tsconfig.shared.json`)
   with `tsc -b` and incremental build info, so an unchanged project is not rechecked.
5. `vitest related <changed files> --run`, which runs only the tests that import the
   changed files.

If a changed file is a config file that affects everything (`package.json`, a tsconfig,
the ESLint, Prettier, Vite or Vitest config), the script runs the full gate instead and
says so.

Keeping output small:

- Test runs use the `dot` reporter and print details for failures only. ESLint and
  Prettier print problems only.
- Never paste a full passing log into a message or a hand-off note. Report one line per
  check (for example `unit: 84 passed, 0 failed`) and the full text of any failure.
- Do not re-run a check that already passed on unchanged files.
- Contract tests use the owner's plan quota: run only the affected file, never in a
  loop, never as part of `check:changed` or the gate.

## 9. SOLID in this codebase

| Principle | What it means here |
|---|---|
| Single responsibility | One reason to change per file. `line-reader` knows bytes, `protocol` knows message shapes, `session` knows the conversation state, `transport` knows processes. A file that needs "and" to describe it is split. |
| Open/closed | What an approval card shows for a tool is an entry in the tables of `features/approvals/ApprovalCard.tsx`; a step's wording is in `features/chat/step-text.ts` and nowhere else. A new `ChatEvent` kind is a new case in the reducer and the converter, checked for exhaustiveness by the compiler (`never` check). |
| Liskov substitution | Every fake in `tests/fakes/` honours the same contract as the real implementation, including error results. A port's contract is written as comments on the interface. |
| Interface segregation | Ports are small and split by client. A service that only reads settings takes a read-only type, not the whole store. |
| Dependency inversion | Services and `session` depend on `ports.ts`. Implementations depend on Node and Electron. Only `main/index.ts` knows both. |

## 10. Conventions enforced by tooling

- **TypeScript:** `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`,
  `noImplicitOverride`, `noFallthroughCasesInSwitch`. No `any`, no non-null `!`, no
  type assertions except at a validated boundary directly after a zod parse.
- **ESLint:** typescript-eslint strict type-checked preset; React hooks rules; import
  boundary rules implementing the table in §2; `no-floating-promises`;
  `switch-exhaustiveness-check`; no default exports (framework entry files excepted);
  no `console` outside `platform/logger.ts`.
- **Forbidden without the reviewer's written agreement:** `@ts-ignore`,
  `@ts-expect-error`, `eslint-disable`, `as unknown as`, timers used to paper over a
  race, retries that hide an error, catching an error to change behaviour silently.
- **Naming:** files `kebab-case.ts`; React component files `PascalCase.tsx`; types and
  components `PascalCase`; functions and variables `camelCase`; constants
  `UPPER_SNAKE_CASE`; booleans read as a statement (`isPending`, `hasAttachments`);
  no abbreviations beyond `id`, `ipc`, `ui`, `url`.
- **Size guides** (a prompt to split, not a hard limit): functions about 40 lines,
  files about 250 lines, components one screen.
- **Comments** explain why, never what. Public port methods carry a one-line contract.
- **Schemas are the source of types:** define the zod schema, derive the type with
  `z.infer`. Never write a type and a schema separately for the same shape.
- **Immutability:** `readonly` on data types and arrays in `shared/`; the reducer
  returns new objects.
- **Formatting:** Prettier, default settings, run in the gate.
- **Package manager: pnpm only.** `npm`, `npx` and `yarn` are never used; the
  equivalents are `pnpm`, `pnpm exec` and `pnpm dlx`. Enforced by: the exact
  `packageManager` field and `engines.pnpm` in `package.json`; a `preinstall` script
  (`scripts/require-pnpm.mjs`, no dependencies, with a unit test) that exits with an
  error unless `npm_config_user_agent` starts with `pnpm/`; `package-lock.json`,
  `yarn.lock`, `npm-shrinkwrap.json` and `.yarnrc*` listed in `.gitignore`; and a lint
  rule or gate check that fails if a script in `package.json` calls `npm`, `npx` or
  `yarn`.
- **Commits:** Conventional Commits, one logical change each, `pnpm check:changed`
  green on each (`git-commit` skill).
- **Project skills:** the skills in `.claude/skills/` are mandatory at the moments
  listed in `CLAUDE.md`. They are short working checklists that point back to these
  documents; the documents stay the source of truth.
- `pnpm gate` = format check + lint + type-check + unit, integration and component
  tests, over the whole repo. It runs once per phase at hand-over (§8.2), not per change.
- `pnpm check:changed` = the same checks limited to what the change touches (§8.2).

## 11. Review gate

Every phase is reviewed by the reviewer session before the next phase starts.

Hand-over from the implementer, after the phase's checks pass:

1. Everything committed.
2. `docs/handoff/phase-N.md` written, including the project skills used.
3. `docs/TEST-MAP.md` updated for everything the phase added.
4. A message to the reviewer with: the commit range `base..head`, one summary line per
   check from the single hand-over run of `pnpm gate` (and the full text of any
   failure), the result of each check listed for the phase, the list of files exempted
   from tests, and every departure from the documents with its reason.

The reviewer reads the code on disk and replies with findings, each marked **must fix**
or **suggestion**. The phase is accepted when no must-fix remains. Review checks, in
order: the phase's spec sections are met; the security controls for the phase hold; the
dependency rules in §2 hold; the standards in this document hold; every row §8.1
requires is present in `docs/TEST-MAP.md` and its test checks behaviour, not
implementation. The reviewer also runs only targeted checks on the files under review.

Questions during a phase go to the reviewer. Permission prompts and anything blocked by
the implementer's own settings go to the owner, never to the reviewer.
