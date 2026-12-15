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

## 3. Source layout (replaces the tree in `02-ARCHITECTURE.md` §4)

```
src/
  shared/
    ipc.ts            channel names, request/response zod schemas, the Api type
    chat.ts           Chat, ChatEvent, Attachment, PermissionMode, ModelChoice (+ schemas)
    errors.ts         AppErrorCode, AppError, Result<T>
  main/
    index.ts          composition root: builds every object, wires them, starts the app
    security.ts       window options, CSP, navigation and permission blocks
    ports.ts          the interfaces in §4
    ipc/
      register.ts     one generic `handle(channel, schema, fn)` helper (validation, sender
                      check, Result wrapping) used by every handler
      chats.ts  folders.ts  approvals.ts  attachments.ts  settings.ts  health.ts  shell.ts
    services/
      chat-service.ts        create, open, send, stop, rename, delete, search
      approval-service.ts    answer approvals
      folder-service.ts      pick, trust, recent
      settings-service.ts    get, set
      health-service.ts      locate + version + status
    claude/
      locate.ts       implements ClaudeLocator
      args.ts         pure: builds argv
      env.ts          pure: builds the child environment
      line-reader.ts  pure: bytes → complete lines
      protocol.ts     zod schemas + pure converters: CLI message → ChatEvent[]
      transport.ts    implements ProcessTransport with node:child_process
      session.ts      implements ChatSession on top of a ProcessTransport
      manager.ts      implements SessionManager (idle and limit rules)
    store/
      paths.ts  json-file.ts
      chat-store.ts  folder-store.ts  settings-store.ts   implement the store ports
    attachments/
      validate.ts     pure: limits, magic bytes, safe name
      attachment-service.ts   implements AttachmentService
    platform/
      dialogs.ts  shell.ts  clock.ts  logger.ts   thin wrappers that implement ports
  preload/
    index.ts          builds the Api object from shared/ipc.ts and exposes it
  renderer/
    main.tsx  index.html
    app/              App shell, layout, providers
    features/
      sidebar/  chat/  composer/  approvals/  folders/  settings/  health/
                      each: components, its store slice or hooks, its styles
    ui/               small presentational parts: Button, Menu, Dialog, Icon, Spinner
    stores/           chat-list-store.ts, chat-store.ts, settings-store.ts, create-store.ts
    api.ts            the single place that reads window.claudeCodeApp
    styles/           tokens.css, base.css
tests/
  unit/  component/  contract/  e2e/  fakes/
```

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
  `ATTACHMENT_LIMIT`, `NOT_FOUND`, `INVALID_REQUEST`, `IO_ERROR`, `INTERNAL`),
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
  `main/attachments/validate.ts` and `renderer/stores/`. No global threshold; UI layout
  code is judged against screenshots, not coverage.
- Every bug fix comes with a test that failed before the fix.

## 9. SOLID in this codebase

| Principle | What it means here |
|---|---|
| Single responsibility | One reason to change per file. `line-reader` knows bytes, `protocol` knows message shapes, `session` knows the conversation state, `transport` knows processes. A file that needs "and" to describe it is split. |
| Open/closed | A new tool's approval view or activity summary is a new entry in a registry (`features/approvals/renderers.ts`, `features/chat/step-summaries.ts`), not a new branch in a growing `switch`. A new `ChatEvent` kind is a new case in the reducer and the converter, checked for exhaustiveness by the compiler (`never` check). |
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
- **Commits:** Conventional Commits, one logical change each, the gate green on each.
- `pnpm gate` = format check + lint + type-check + unit and component tests.

## 11. Review gate

Every phase is reviewed by the reviewer session before the next phase starts.

Hand-over from the implementer, after the phase's checks pass:

1. Everything committed.
2. `docs/handoff/phase-N.md` written.
3. A message to the reviewer with: the commit range `base..head`, the full output of
   `pnpm gate`, the result of each check listed for the phase, and every departure from
   the documents with its reason.

The reviewer reads the code on disk and replies with findings, each marked **must fix**
or **suggestion**. The phase is accepted when no must-fix remains. Review checks, in
order: the phase's spec sections are met; the security controls for the phase hold; the
dependency rules in §2 hold; the standards in this document hold; tests exist and test
behaviour, not implementation.

Questions during a phase go to the reviewer. Permission prompts and anything blocked by
the implementer's own settings go to the owner, never to the reviewer.
