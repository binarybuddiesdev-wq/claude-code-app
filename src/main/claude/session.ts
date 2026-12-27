import type {
  Answers,
  ApprovalDecision,
  Catalog,
  ChatEvent,
  ChatStatus,
  EffortChoice,
  ModelChoice,
  PermissionMode,
  Scripts,
} from "../../shared/chat";
import { err, ok, type AppErrorCode, type Result } from "../../shared/errors";
import type {
  ChatSession,
  ExitInfo,
  Logger,
  OutgoingMessage,
  ProcessTransport,
  SessionStart,
  SessionState,
  TransportFactory,
} from "../ports";
import { TO_MANUAL, sessionUpdates } from "./always-allow";
import { CatalogRequest } from "./catalog-request";
import { ConnectorRequests } from "./connector-requests";
import { RewindRequests } from "./rewind-requests";
import type { Reported } from "../../shared/ipc";
import {
  allowLine,
  mcpStatusLine,
  LIST_ID,
  REWIND_ID,
  rewindLine,
  SWITCH_ID,
  toggleConnectorLine,
  denyLine,
  getSettingsLine,
  initializeLine,
  interruptLine,
  parseLine,
  setEffortLine,
  setModeLine,
  setModelLine,
  unsupportedRequestLine,
  userMessageLine,
  type CliMessage,
} from "./protocol";

type Ask = Extract<CliMessage, { kind: "approval_request" }>;
type TurnEnd = Extract<ChatEvent, { kind: "turn_end" }>;

const DENIED = "The user denied this action.";
/** Without this Claude takes the words for a fault of the tool and ignores them. */
const DENIED_SAYING = `${DENIED} To say what to do instead, the user wrote:\n`;
/** 2.1.355 also reports this in `result`; older versions only on stderr. */
const LOST_SESSION = /No conversation found with session ID/;
const STDERR_LIMIT = 4000;

/** Every answer must be to a question of this request (S24). */
function answersAll(ask: Ask, answers: Answers): boolean {
  const asked = new Set(ask.questions?.map((each) => each.question));
  return (
    ask.questions !== undefined &&
    Object.keys(answers).every((question) => asked.has(question))
  );
}

/** The conversation state machine of 02-ARCHITECTURE §7. */
export class Session implements ChatSession {
  state: SessionState = "idle";
  private transport: ProcessTransport | undefined;
  private start: SessionStart;
  private readonly listeners: ((event: ChatEvent) => void)[] = [];
  /** Open approval requests by id; anything not here cannot be answered (S24). */
  private readonly pending = new Map<string, Ask>();
  private readonly deniedCalls = new Set<string>();
  private status: ChatStatus = "idle";
  private isRetrying = false;
  private messageId = "";
  /** What the last answer held, for the usage meter (F39). */
  private context: { tokens: number; model: string } | undefined;
  private stderr = "";
  private hasSeenInit = false;
  private scripts: Scripts = { done: 0, total: 0 };
  private isStopRequested = false;
  private isSessionLost = false;
  private controlCount = 0;
  private asked: CatalogRequest | undefined;
  private readonly requests = new ConnectorRequests();
  private readonly rewinds = new RewindRequests();
  /** A process stopped while it was starting, which quitting must wait for. */
  private leaving: Promise<void> | undefined;

  constructor(
    private readonly factory: TransportFactory,
    start: SessionStart,
    private readonly logger: Logger,
  ) {
    this.start = start;
  }

  onEvent(listener: (event: ChatEvent) => void): void {
    this.listeners.push(listener);
  }

  warm(): void {
    this.transport ??= this.open();
  }

  send(message: OutgoingMessage): Result<void> {
    if (this.isTurnActive()) {
      return err("SESSION_BUSY", "A reply is still in progress");
    }
    const transport = this.transport ?? this.open();
    this.state = "starting";
    this.isStopRequested = false;
    const { text, attachments = [], checkpoint } = message;
    this.emit({
      kind: "user_message",
      text,
      ...(checkpoint === undefined ? {} : { checkpoint }),
      ...(attachments.length === 0 ? {} : { attachments }),
    });
    this.setStatus("starting");
    this.reportScripts();
    transport.write(userMessageLine(message));
    return ok(undefined);
  }

  stop(): void {
    if (!this.isTurnActive()) return;
    if (this.state === "starting" && !this.hasSeenInit) {
      this.stopStarting();
      return;
    }
    this.isStopRequested = true;
    this.denyPending();
    if (this.state === "waiting_approval") this.state = "running";
    this.transport?.write(interruptLine(this.nextControlId()));
  }

  /**
   * Until the start-up scripts have ended Claude Code answers no interrupt, and Claude has
   * not seen the message (03 §4). So that process goes, and another gets ready.
   */
  private stopStarting(): void {
    const starting = this.transport;
    this.transport = undefined;
    this.asked?.finish();
    this.requests.finish();
    this.rewinds.finish();
    this.state = "idle";
    this.endTurn({ kind: "turn_end", outcome: "stopped" });
    this.leaving = starting?.kill().then(() => {
      if (this.state === "idle") this.warm();
    });
  }

  setMode(mode: PermissionMode): void {
    this.start = { ...this.start, mode };
    this.transport?.write(setModeLine(this.nextControlId(), mode));
  }

  setModel(model: ModelChoice): void {
    this.start = { ...this.start, model };
    this.transport?.write(setModelLine(this.nextControlId(), model));
  }

  setEffort(effort: EffortChoice): void {
    this.start = { ...this.start, effort };
    this.transport?.write(setEffortLine(this.nextControlId(), effort));
  }

  connectors(): Promise<Reported["connectors"]> {
    if (this.transport === undefined) return Promise.resolve([]);
    this.controlCount += 1;
    const id = `${LIST_ID}${String(this.controlCount)}`;
    // Waited for before it is written, as an answer may come at once.
    const listed = this.requests.list(id);
    this.transport.write(mcpStatusLine(id));
    return listed;
  }

  switchConnector(name: string, isOn: boolean): Promise<Result<void>> {
    if (this.transport === undefined) {
      return Promise.resolve(err("NOT_FOUND", "No Claude Code is running"));
    }
    this.controlCount += 1;
    const id = `${SWITCH_ID}${String(this.controlCount)}`;
    const switched = this.requests.switched(id);
    this.transport.write(toggleConnectorLine(id, name, isOn));
    return switched;
  }

  get isRewinding(): boolean {
    return this.rewinds.isWaiting;
  }

  rewind(
    checkpoint: string,
    isDryRun: boolean,
  ): Promise<Result<readonly string[]>> {
    if (this.isTurnActive()) {
      return Promise.resolve(
        err("SESSION_BUSY", "A reply is still in progress"),
      );
    }
    const transport = this.transport ?? this.open();
    this.transport = transport;
    this.controlCount += 1;
    const id = `${REWIND_ID}${String(this.controlCount)}`;
    // Waited for before it is written, as an answer may come at once.
    const done = this.rewinds.asked(id);
    transport.write(rewindLine(id, checkpoint, isDryRun));
    return done;
  }

  catalog(): Promise<Catalog> {
    if (this.transport === undefined) return Promise.resolve({ models: [] });
    return (this.asked ?? this.initialise(this.transport)).result;
  }

  /** Once per process; a project's instructions travel with it (F19). */
  private initialise(transport: ProcessTransport): CatalogRequest {
    const asked = new CatalogRequest(() => ({
      model: this.start.model === "default",
      effort: this.start.effort === "default",
    }));
    this.asked = asked;
    transport.write(
      initializeLine(
        this.nextControlId(),
        this.start.instructions,
        this.start.python,
      ),
    );
    transport.write(getSettingsLine(this.nextControlId()));
    return asked;
  }

  pendingFile(requestId: string): string | undefined {
    const path = this.pending.get(requestId)?.input["file_path"];
    return typeof path === "string" ? path : undefined;
  }

  answerApproval(requestId: string, decision: ApprovalDecision): Result<void> {
    const ask = this.pending.get(requestId);
    if (ask === undefined) {
      return err("NOT_FOUND", "No pending approval with that id");
    }
    if (
      decision.behavior === "allowAlways" &&
      sessionUpdates(ask.toolName, ask.input, ask.suggestions).length === 0
    ) {
      return err("NOT_FOUND", "Always allow is not offered for this request");
    }
    if (decision.behavior === "answer" && !answersAll(ask, decision.answers)) {
      return err("NOT_FOUND", "That question was not asked");
    }
    this.answer(ask, decision);
    if (this.pending.size === 0) {
      this.state = "running";
      this.setStatus("responding");
    }
    return ok(undefined);
  }

  async dispose(): Promise<void> {
    const transport = this.transport;
    this.denyPending();
    // Let go first, so the exit this causes is not reported as a crash.
    this.transport = undefined;
    this.asked?.finish();
    this.requests.finish();
    this.rewinds.finish();
    if (this.isTurnActive()) {
      this.endTurn({ kind: "turn_end", outcome: "stopped" });
    }
    this.state = "stopped";
    await Promise.all([transport?.kill(), this.leaving]);
  }

  private open(): ProcessTransport {
    const transport = this.factory(this.start);
    this.transport = transport;
    this.asked = undefined;
    this.stderr = "";
    this.hasSeenInit = false;
    this.scripts = { done: 0, total: 0 };
    this.isSessionLost = false;
    transport.onLine((line) => {
      if (this.transport === transport) this.receive(line);
    });
    transport.onStderr((text) => {
      this.stderr = (this.stderr + text).slice(-STDERR_LIMIT);
    });
    transport.onExit((info) => {
      if (this.transport === transport) this.exited(info);
    });
    // Before the first message, or the reply would not know what to do with files (F41).
    this.initialise(transport);
    return transport;
  }

  private receive(line: string): void {
    const message = parseLine(line);
    switch (message.kind) {
      case "init":
        this.initialised();
        break;
      case "startup_script":
        this.scripts = message.isDone
          ? { ...this.scripts, done: this.scripts.done + 1 }
          : { ...this.scripts, total: this.scripts.total + 1 };
        this.reportScripts();
        break;
      case "retry": {
        const { attempt, of } = message;
        this.isRetrying = true;
        this.emit({
          kind: "status",
          status: this.status,
          retry: { attempt, of },
        });
        break;
      }
      case "answer_complete":
        this.setStatus("finishing");
        break;
      case "mode":
        this.modeReported(message.mode);
        break;
      case "thinking":
        this.setStatus("thinking");
        break;
      case "message_start":
        this.messageId = message.messageId;
        break;
      case "text_delta":
        this.setStatus("responding");
        this.emit({
          kind: "assistant_text_delta",
          messageId: this.messageId,
          text: message.text,
        });
        break;
      case "events":
        this.context = message.context ?? this.context;
        for (const event of message.events) this.emit(this.markDenied(event));
        break;
      case "limits": {
        const { fiveHour, week } = message;
        this.emit({
          kind: "meter",
          ...(fiveHour === undefined ? {} : { fiveHour }),
          ...(week === undefined ? {} : { week }),
        });
        break;
      }
      case "auth_failed":
        this.notice(message.text, "CLAUDE_NOT_LOGGED_IN");
        break;
      case "approval_request":
        this.ask(message);
        break;
      case "unsupported_request":
        this.logger.warn("claude.request_refused");
        this.transport?.write(unsupportedRequestLine(message.requestId));
        break;
      case "control_error":
        this.notice(message.text);
        break;
      case "models":
      case "applied":
        this.asked?.receive(message);
        break;
      case "listed":
        this.requests.listed(message.requestId, message.connectors);
        break;
      case "rewound":
        this.rewinds.answered(message.requestId, message.files, message.error);
        break;
      case "switched":
        this.requests.answered(message.requestId, message.error);
        break;
      case "connectors":
      case "usage":
        // Only the inventory asks for them (F20, F25).
        break;
      case "result":
        this.finished(message);
        break;
      case "ignored":
        this.logger.debug("claude.line_ignored", { label: message.label });
        break;
      default:
        message satisfies never;
    }
  }

  private reportContext(windows: Readonly<Record<string, number>> = {}): void {
    const { context } = this;
    if (context === undefined) return;
    // The long-context variant is named with a suffix, such as "[1m]".
    const size = Object.entries(windows).find(
      ([name]) =>
        name === context.model || name.startsWith(`${context.model}[`),
    )?.[1];
    if (size === undefined) return;
    const percent = Math.min(Math.round((context.tokens / size) * 100), 100);
    this.emit({ kind: "meter", context: percent });
  }

  /** Only while they are what the user waits for. */
  private reportScripts(): void {
    if (this.state !== "starting" || this.hasSeenInit) return;
    const { scripts } = this;
    if (scripts.total === 0) return;
    this.emit({ kind: "status", status: "starting", scripts });
  }

  get isResumable(): boolean {
    return this.start.isResume;
  }

  private initialised(): void {
    this.hasSeenInit = true;
    // The transcript now exists, so any later start must resume it.
    this.start = { ...this.start, isResume: true };
    if (this.state === "starting") this.state = "running";
  }

  /** The CLI changes mode by itself too, for example when a plan is approved. */
  private modeReported(mode: PermissionMode): void {
    if (mode === this.start.mode) return;
    this.start = { ...this.start, mode };
    this.emit({ kind: "mode_changed", mode });
  }

  private ask(request: Ask): void {
    this.pending.set(request.requestId, request);
    this.state = "waiting_approval";
    const { requestId, toolUseId, toolName, input, questions } = request;
    // Before the request goes out, so an immediate answer is not overwritten.
    this.setStatus("waiting_approval");
    this.emit({
      kind: "approval_request",
      requestId,
      toolUseId,
      toolName,
      input,
      canAlwaysAllow:
        sessionUpdates(toolName, input, request.suggestions).length > 0,
      ...(questions === undefined ? {} : { questions }),
    });
  }

  private answer(ask: Ask, decision: ApprovalDecision): void {
    const { requestId, toolUseId, input } = ask;
    this.pending.delete(requestId);
    if (decision.behavior !== "deny") {
      const updates =
        ask.toolName === "ExitPlanMode"
          ? [TO_MANUAL]
          : decision.behavior === "allowAlways"
            ? sessionUpdates(ask.toolName, ask.input, ask.suggestions)
            : [];
      const answers =
        decision.behavior === "answer" ? { answers: decision.answers } : {};
      // What was asked goes back as it came; only the answers are added (S25).
      this.transport?.write(
        allowLine(requestId, { ...input, ...answers }, updates),
      );
      this.emit({
        kind: "approval_answer",
        requestId,
        decision: "allow",
        ...answers,
      });
      for (const update of updates) {
        if (update.type !== "setMode") continue;
        // Kept, so a restarted process is in the mode the chat now shows.
        this.modeReported(update.mode === "default" ? "manual" : "acceptEdits");
      }
      return;
    }
    const { reason } = decision;
    this.deniedCalls.add(toolUseId);
    this.transport?.write(
      denyLine(
        requestId,
        reason === undefined ? DENIED : DENIED_SAYING + reason,
      ),
    );
    this.emit({
      kind: "approval_answer",
      requestId,
      decision: "deny",
      ...(reason === undefined ? {} : { reason }),
    });
  }

  denyPending(): void {
    for (const ask of [...this.pending.values()]) {
      this.answer(ask, { behavior: "deny" });
    }
  }

  private markDenied(event: ChatEvent): ChatEvent {
    return event.kind === "tool_result" && this.deniedCalls.has(event.toolUseId)
      ? { ...event, denied: true }
      : event;
  }

  private finished(result: Extract<CliMessage, { kind: "result" }>): void {
    if (result.isSessionLost) this.lostSession();
    this.reportContext(result.windows);
    this.denyPending();
    // Idle before turn_end goes out, so its listeners may send the next message.
    this.state = "idle";
    if (this.isStopRequested) {
      this.endTurn({ kind: "turn_end", outcome: "stopped" });
    } else if (result.isError) {
      this.endTurn({ kind: "turn_end", outcome: "error", error: result.text });
    } else {
      this.endTurn({ kind: "turn_end", outcome: "done" });
    }
  }

  private exited(info: ExitInfo): void {
    // The process is gone, so the denials are recorded but not written.
    this.transport = undefined;
    this.asked?.finish();
    this.requests.finish();
    this.rewinds.finish();
    this.denyPending();
    const wasActive = this.isTurnActive();
    this.state = "stopped";
    if (info.code === null && info.signal === null) {
      this.notice("Claude Code could not be started", "CLAUDE_NOT_FOUND");
    } else if (LOST_SESSION.test(this.stderr) && !this.isSessionLost) {
      this.lostSession();
    }
    if (!wasActive) return;
    if (this.isStopRequested) {
      this.endTurn({ kind: "turn_end", outcome: "stopped" });
      return;
    }
    // Stderr explains a start-up failure; it goes to the chat, never to the log (S39).
    const detail = this.hasSeenInit ? "" : this.stderr.trim();
    const error = `Claude Code exited (code ${String(info.code)})`;
    this.endTurn({
      kind: "turn_end",
      outcome: "error",
      error: detail === "" ? error : `${error}: ${detail}`,
    });
  }

  private lostSession(): void {
    this.isSessionLost = true;
    this.notice("Claude Code no longer has this conversation", "SESSION_LOST");
  }

  private isTurnActive(): boolean {
    return (
      this.state === "starting" ||
      this.state === "running" ||
      this.state === "waiting_approval"
    );
  }

  private endTurn(event: TurnEnd): void {
    this.emit(event);
    this.setStatus("idle");
  }

  private notice(text: string, code?: AppErrorCode): void {
    this.emit({
      kind: "notice",
      text,
      ...(code === undefined ? {} : { code }),
    });
  }

  private setStatus(status: ChatStatus): void {
    // The same status again takes the retry line away.
    if (status === this.status && !this.isRetrying) return;
    this.isRetrying = false;
    this.status = status;
    this.emit({ kind: "status", status });
  }

  private emit(event: ChatEvent): void {
    for (const listener of this.listeners) listener(event);
  }

  private nextControlId(): string {
    this.controlCount += 1;
    return `app-${String(this.controlCount)}`;
  }
}
