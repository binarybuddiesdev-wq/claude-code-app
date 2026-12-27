import type { Reported } from "../../shared/ipc";
import { sep } from "node:path";
import type {
  ApprovalDecision,
  Catalog,
  ChatEvent,
  ChatStatus,
  EffortChoice,
  ModelChoice,
  PermissionMode,
} from "../../shared/chat";
import { err, ok, type Result } from "../../shared/errors";
import type { OpenedChat } from "../../shared/ipc";
import type { ChatHistory } from "./chat-history";
import { refreshCopy } from "./imported-chat";
import type {
  Attachments,
  ChatSession,
  ClaudeLocator,
  EventSink,
  FolderStore,
  ProjectStore,
  SessionChat,
  SessionManager,
  SessionState,
  SettingsStore,
  SetupStamp,
  TerminalSessions,
  TextFiles,
  Workspace,
  MadeSince,
  Clock,
} from "../ports";
import { stepPath } from "./step-path";
import type { IdleChat } from "./undo-service";

interface Written {
  readonly checkpoint: string;
  /** The file of each write call, by the call's id. */
  readonly calls: Map<string, string>;
  /** By file: how the last write that worked left it. */
  readonly left: Map<string, Promise<Result<string | null>>>;
}

export interface ChatServiceDependencies {
  readonly folders: FolderStore;
  readonly projects: ProjectStore;
  readonly workspace: Workspace;
  readonly settings: SettingsStore;
  readonly setup: SetupStamp;
  readonly files: TextFiles;
  readonly locator: ClaudeLocator;
  readonly manager: SessionManager;
  readonly sink: EventSink;
  readonly history: ChatHistory;
  readonly attachments: Attachments;
  readonly madeSince: MadeSince;
  readonly clock: Clock;
  readonly sessions: TerminalSessions;
}

const hasTranscript = (event: ChatEvent) =>
  event.kind === "assistant_text" ||
  event.kind === "tool_call" ||
  (event.kind === "turn_end" && event.outcome === "done");

/** The one that asks more (F5). */
const ASKS: readonly PermissionMode[] = [
  "plan",
  "manual",
  "acceptEdits",
  "auto",
];
const stricter = (a: PermissionMode, b: PermissionMode) =>
  ASKS.indexOf(a) <= ASKS.indexOf(b) ? a : b;

/** One is the other or lies inside it, so a look in one can find the other's files. */
const overlap = (a: string, b: string) => {
  const [first, second] = [a, b].map(
    (path) =>
      // A drive's root already ends with the separator.
      path.toLowerCase().replace(/[\\/]+$/, "") + sep,
  );
  return first?.startsWith(second ?? "") || second?.startsWith(first ?? "");
};

/** What the window shows for a session that is in a turn. */
const BUSY: Partial<Record<SessionState, ChatStatus>> = {
  starting: "starting",
  running: "responding",
  waiting_approval: "waiting_approval",
};

interface OpenChat extends SessionChat {
  readonly executable: string;
  readonly folderId: string | null;
  readonly projectId: string | null;
  /** It has had a message, so it is in the history. */
  readonly isSaved: boolean;
  /** How often its folder had been removed when it was made (S29). */
  readonly removals: number;
  /** Never goes in the history, and is discarded when left (F31). */
  readonly isIncognito?: boolean;
  /** The plugins and settings there were when it was made (02 §3). */
  readonly setup?: string;
}

/** Incognito keeps nothing, so it neither reads nor writes memory (F31). */
/** Incognito chats keep no copies of files, so they have no Undo (F31, F49). */
const checkpointFor = (chat: { readonly isIncognito?: boolean }) =>
  chat.isIncognito === true ? {} : { checkpoint: crypto.randomUUID() };

/**
 * The writes the changed-files card shows (F38). A file changed any other way no longer
 * matches its record, so Undo leaves it alone.
 */
const WRITES = new Set(["Write", "Edit"]);

const withoutMemory = (isIncognito: boolean | undefined, isMemoryOn: boolean) =>
  isIncognito === true || !isMemoryOn;

/** How many processes are started and waiting for a first message (02 §3). */
const WAITING = 2;

/** As `attachments/made-files.ts` allows: file times are coarser than the clock. */
const SLACK_MS = 1000;

/** The chats in use. Saved ones can be opened again from the history. */
export class ChatService {
  private readonly chats = new Map<string, OpenChat>();

  /** Started chats that have had no message yet, the newest first (02 §3). */
  private waiting: readonly string[] = [];
  /** The waiting one a window holds, if any. */
  private shown: string | undefined;
  /** Given to a window, or started with what has since changed: no one else gets these. */
  private readonly handed = new Set<string>();
  private quitting = false;
  /** Folder ids removed since the app started, and how often. */
  private readonly removals = new Map<string, number>();
  /** The folder "New" would start in, once something has asked for a chat. */
  private next: { readonly folderId: string | null } | undefined;
  private requests = 0;
  /** Chats that have been sent a message; none of them may wait again. */
  private readonly used = new Set<string>();
  /** When the message a chat is answering was sent (F41). */
  private readonly asked = new Map<string, Date>();
  /** Files being copied into a chat's folder, which removing the chat waits for. */
  private readonly showing = new Map<string, Promise<void>>();
  /** When an incognito answer last ended in a folder (F31, F41). */
  private readonly unseen = new Map<string, Date>();
  /** Imported chats whose terminal session is being looked at. */
  private readonly copying = new Map<string, Promise<Result<void>>>();
  /** Filling the pool; one at a time, so two never start the same spare. */
  private filling: Promise<void> = Promise.resolve();
  /** Resolves when the process started last is ready for a message. */
  private starting: Promise<unknown> = Promise.resolve();
  private catalog: Catalog = { models: [] };
  /** Nothing may start or reopen these; ids are never used again. */
  /** Were replying when the memory setting changed. */
  private readonly outdated = new Set<string>();
  private readonly deleting = new Set<string>();
  /** Copying attachments takes a moment; a second send must not slip in. */
  private readonly sending = new Map<string, Promise<unknown>>();

  /** By incognito chat: the file of each step, by the step's id. */
  private readonly unsavedSteps = new Map<string, Map<string, string>>();

  private readonly writing = new Map<string, Written>();
  private readonly undoing = new Set<string>();

  constructor(private readonly deps: ChatServiceDependencies) {}

  /** A null folder is the app's own workspace, which needs no trust prompt (S29). */
  async create(
    folderId: string | null,
    projectId: string | null = null,
    isIncognito = false,
    heldChatId: string | null = null,
  ): Promise<Result<{ chatId: string }>> {
    const request = ++this.requests;
    const wanted = { folderId, projectId, isIncognito };
    let chat = await this.ready(wanted, heldChatId);
    if (chat === undefined) {
      const added = await this.add(folderId, projectId, isIncognito);
      if (!added.ok) return added;
      chat = added.value;
      this.handed.add(chat.chatId);
    }
    // A slow, older request must not stop the processes of a newer one.
    if (request === this.requests && !this.isWithdrawn(chat)) {
      this.next = { folderId };
      this.show(chat.chatId);
      // In the background: the window is waiting to send its message.
      void this.fill();
    }
    return ok({ chatId: chat.chatId });
  }

  /** A waiting chat that is what would be started now; the held one first. */
  private async ready(
    wanted: Pick<OpenChat, "folderId" | "projectId" | "isIncognito">,
    heldChatId: string | null = null,
  ): Promise<OpenChat | undefined> {
    for (const chatId of [heldChatId ?? "", ...this.waiting]) {
      const chat = this.chats.get(chatId);
      if (
        chat?.folderId === wanted.folderId &&
        chat.projectId === wanted.projectId &&
        chat.isIncognito === wanted.isIncognito &&
        (await this.isStillFit(chat)) &&
        // Checked last and taken at once, so two requests never get the same one.
        (chatId === heldChatId || !this.handed.has(chatId))
      ) {
        this.handed.add(chatId);
        return chat;
      }
    }
    return undefined;
  }

  /** The window holds this one now, so it is started without waiting for a turn. */
  private show(chatId: string): void {
    const chat = this.chats.get(chatId);
    if (this.isQuitting() || chat === undefined || this.isWithdrawn(chat)) {
      return;
    }
    this.shown = chatId;
    this.waiting = [chatId, ...this.waiting.filter((id) => id !== chatId)];
    this.deps.manager.keep(this.waiting);
    this.startInTurn(chatId, true);
  }

  /** Tops the pool up in the background. */
  private fill(): Promise<void> {
    this.filling = this.filling
      .then(() => this.refill())
      // A spare is a convenience: the chat that needs one reports what is wrong.
      .catch(() => undefined);
    return this.filling;
  }

  /** Resolves when the pool is full and its processes are ready. */
  async settled(): Promise<void> {
    await this.filling;
    await this.starting;
  }

  private async refill(): Promise<void> {
    if (this.next === undefined || this.isQuitting()) return;
    const plain = { ...this.next, projectId: null, isIncognito: false };
    const spares: string[] = [];
    const count = () => spares.length + (this.shown === undefined ? 0 : 1);
    for (const chatId of this.waiting) {
      const chat = this.chats.get(chatId);
      if (count() >= WAITING || this.handed.has(chatId)) continue;
      if (
        chat?.folderId === plain.folderId &&
        chat.projectId === null &&
        chat.isIncognito === false &&
        (await this.isStillFit(chat))
      ) {
        spares.push(chatId);
      }
    }
    while (count() < WAITING) {
      const added = await this.add(plain.folderId, null);
      // The folder or claude.exe is gone: the next request will say so.
      if (!added.ok || this.isQuitting()) break;
      spares.push(added.value.chatId);
    }
    // Read now: a window may have taken another, or sent a message, meanwhile.
    const { shown } = this;
    const kept = [...(shown === undefined ? [] : [shown]), ...spares]
      .filter((id) => this.chats.has(id) && !this.used.has(id))
      .filter((id, index, all) => all.indexOf(id) === index)
      // One a window left, or dropped while this ran, does not wait again.
      .filter((id) => id === shown || !this.handed.has(id))
      .filter((id) => !this.deleting.has(id) && this.mayStart(id))
      .slice(0, WAITING);
    if (this.isQuitting()) return;
    const dropped = this.waiting.filter((id) => !kept.includes(id));
    this.waiting = kept;
    // Only its process goes: another window may still send to it (F29).
    // Its folder is removed at quit.
    const released = dropped.map((id) => this.deps.manager.release(id));
    // Named before they are made, so making them stops no other chat's process.
    this.deps.manager.keep(kept);
    for (const chatId of kept) this.startInTurn(chatId, chatId === shown);
    await Promise.all(released);
  }

  /**
   * The one a window holds starts at once; a spare once the one before it is ready.
   * Every process runs the start-up scripts, and two at once make the first wait longer.
   */
  private startInTurn(chatId: string, isShown: boolean): void {
    const chat = this.chats.get(chatId);
    if (chat === undefined) return;
    // Made now, so the chat can be handed out before its process is started.
    const session = this.sessionFor(chat);
    const start = () => {
      // Released or withdrawn meanwhile, or the app is closing.
      if (
        this.isQuitting() ||
        !this.mayStart(chatId) ||
        this.deps.manager.find(chatId) !== session
      ) {
        return undefined;
      }
      session.warm();
      // Answered once the start-up scripts have ended, or the process has.
      return session.catalog();
    };
    this.starting = isShown
      ? Promise.resolve(start())
      : this.starting.then(start);
  }

  /** A scheduled message in its own chat; the one started ahead is left alone (F21). */
  async run(
    folderId: string | null,
    prompt: string,
    title: string,
  ): Promise<Result<{ chatId: string }>> {
    const added = await this.add(folderId, null);
    if (!added.ok) return added;
    const { chatId } = added.value;
    this.save(added.value, title);
    this.deps.history.change(chatId, { isScheduled: true });
    const sent = await this.send(chatId, prompt);
    return sent.ok ? ok({ chatId }) : sent;
  }

  /** The project's instructions apply from the chat's next start (F19). */
  async moveToProject(
    chatId: string,
    projectId: string | null,
  ): Promise<Result<void>> {
    if (projectId !== null) {
      const found = await this.deps.projects.get(projectId);
      if (!found.ok) return found;
    }
    const chat = this.chats.get(chatId);
    if (chat !== undefined) this.chats.set(chatId, { ...chat, projectId });
    return this.deps.history.setProject(chatId, projectId);
  }

  /** In a turn, which includes waiting for an approval. */
  isBusy(chatId: string): boolean {
    // Its process must stay until the files are back (F49).
    if (this.undoing.has(chatId)) return true;
    const state = this.deps.manager.find(chatId)?.state;
    return state !== undefined && BUSY[state] !== undefined;
  }

  private async add(
    folderId: string | null,
    projectId: string | null,
    isIncognito = false,
  ): Promise<Result<OpenChat>> {
    const removals = this.removalsOf(folderId);
    const found = await this.place(folderId);
    if (!found.ok) return found;
    const chatId = crypto.randomUUID();
    const sessionId = crypto.randomUUID();
    const addDir = await this.deps.attachments.folder(chatId);
    if (!addDir.ok) return addDir;
    const instructions = await this.instructionsOf(projectId);
    const setup = await this.deps.setup.read();
    // Last wait before the chat is registered, so a later mode change reaches it.
    const { mode, model, effort, isMemoryOn } = await this.deps.settings.get();
    const chat = {
      isMemoryOff: withoutMemory(isIncognito, isMemoryOn),
      chatId,
      sessionId,
      folderId,
      projectId,
      ...instructions,
      ...found.value,
      addDir: addDir.value,
      isResume: false,
      isSaved: false,
      isIncognito,
      removals,
      setup,
      mode,
      model,
      effort,
    };
    this.chats.set(chatId, chat);
    return ok(chat);
  }

  /** A method, because it can turn true during any wait. */
  private isQuitting(): boolean {
    return this.quitting;
  }

  /** Called before the processes are ended at quit, so none starts after it (S22). */
  shutDown(): void {
    this.quitting = true;
  }

  /** At quit: chats started ahead and incognito ones leave nothing behind. */
  async close(): Promise<void> {
    this.next = undefined;
    await this.filling;
    await Promise.all(this.showing.values());
    for (const chat of this.chats.values()) {
      // discard() leaves a chat with a history alone.
      if (!chat.isSaved || chat.isIncognito === true) {
        await this.deps.attachments.discard(chat.chatId);
      }
    }
  }

  /** Waiting, alive, and what would be started now is the same (02 §3). */
  private async isStillFit(chat: OpenChat): Promise<boolean> {
    const place = await this.place(chat.folderId);
    const { instructions } = await this.instructionsOf(chat.projectId);
    const { isMemoryOn } = await this.deps.settings.get();
    const setup = await this.deps.setup.read();
    return (
      chat.setup === setup &&
      chat.isMemoryOff === withoutMemory(chat.isIncognito, isMemoryOn) &&
      place.ok &&
      place.value.cwd === chat.cwd &&
      place.value.executable === chat.executable &&
      instructions === chat.instructions &&
      this.waiting.includes(chat.chatId) &&
      this.deps.manager.find(chat.chatId)?.state === "idle"
    );
  }

  /** What they were started with has changed: they go, and others take their place. */
  dropWaiting(): Promise<void> {
    return this.drop(() => true);
  }

  /** A folder was removed, which takes its trust back: nothing runs in it (S29). */
  async forgetFolder(folderId: string): Promise<void> {
    this.removals.set(folderId, this.removalsOf(folderId) + 1);
    if (this.next?.folderId === folderId) this.next = { folderId: null };
    const dropped = this.drop((chat) => chat.folderId === folderId);
    const released = [...this.chats.values()]
      .filter((chat) => chat.folderId === folderId)
      .map((chat) => {
        return this.renew(chat.chatId);
      });
    await Promise.all([dropped, ...released]);
  }

  /**
   * Ends a chat's process, so that its next message starts another. What Claude Code
   * has is resumed, also when a first reply had not said a word.
   */
  private renew(chatId: string): Promise<void> {
    const chat = this.chats.get(chatId);
    if (
      chat !== undefined &&
      this.deps.manager.find(chatId)?.isResumable === true
    ) {
      this.chats.set(chatId, { ...chat, isResume: true });
    }
    return this.deps.manager.release(chatId);
  }

  private removalsOf(folderId: string | null): number {
    return this.removals.get(folderId ?? "") ?? 0;
  }

  /** Its folder was removed after it was made. */
  private isWithdrawn(chat: OpenChat): boolean {
    return chat.removals !== this.removalsOf(chat.folderId);
  }

  private mayStart(chatId: string): boolean {
    const chat = this.chats.get(chatId);
    return chat !== undefined && !this.isWithdrawn(chat);
  }

  /** A withdrawn chat may be used again once its folder is trusted again. */
  private async restore(chat: OpenChat): Promise<Result<void>> {
    const removals = this.removalsOf(chat.folderId);
    const found = await this.place(chat.folderId);
    if (!found.ok) return found;
    const current = this.chats.get(chat.chatId);
    if (current !== undefined) {
      this.chats.set(chat.chatId, { ...current, removals });
    }
    return ok(undefined);
  }

  /** At once, so that nothing is handed one of them; others take their place. */
  private async drop(which: (chat: OpenChat) => boolean): Promise<void> {
    const dropped = this.waiting.filter((id) => {
      const chat = this.chats.get(id);
      return chat === undefined || which(chat);
    });
    this.waiting = this.waiting.filter((id) => !dropped.includes(id));
    for (const id of dropped) this.handed.add(id);
    if (dropped.includes(this.shown ?? "")) this.shown = undefined;
    const released = dropped.map((id) => this.deps.manager.release(id));
    void this.fill();
    await Promise.all(released);
  }

  async getMode(): Promise<Result<PermissionMode>> {
    return ok((await this.deps.settings.get()).mode);
  }

  /** Saved first, so a mode that cannot be remembered changes nothing. */
  async setMode(mode: PermissionMode): Promise<Result<void>> {
    const saved = await this.deps.settings.setMode(mode);
    if (!saved.ok) return saved;
    for (const [chatId, chat] of this.chats) {
      this.chats.set(chatId, { ...chat, mode });
      this.deps.manager.find(chatId)?.setMode(mode);
      // Every window showing it must say what it now allows.
      this.deps.sink.emit(chatId, { kind: "mode_changed", mode });
      if (chat.isSaved) this.deps.history.change(chatId, { mode });
    }
    return saved;
  }

  /**
   * After the preferences change: no message may reach a process started with the other
   * memory setting. One that is replying finishes, and is renewed at the next send.
   */
  async useMemory(): Promise<void> {
    const { isMemoryOn } = await this.deps.settings.get();
    const ended: Promise<void>[] = [];
    for (const [chatId, chat] of this.chats) {
      const isMemoryOff = withoutMemory(chat.isIncognito, isMemoryOn);
      if (chat.isMemoryOff === isMemoryOff) continue;
      this.chats.set(chatId, { ...chat, isMemoryOff });
      if (this.isBusy(chatId)) this.outdated.add(chatId);
      else ended.push(this.renew(chatId));
    }
    await Promise.all(ended);
    void this.fill();
  }

  async getModel(): Promise<Result<ModelChoice>> {
    return ok((await this.deps.settings.get()).model);
  }

  async getEffort(): Promise<Result<EffortChoice>> {
    return ok((await this.deps.settings.get()).effort);
  }

  async setModel(
    model: ModelChoice,
    shownChatId: string | null,
  ): Promise<Result<void>> {
    const saved = await this.deps.settings.setModel(model);
    if (!saved.ok) return saved;
    this.change(shownChatId, { model }, (session) => {
      session.setModel(model);
    });
    return saved;
  }

  async setEffort(
    effort: EffortChoice,
    shownChatId: string | null,
  ): Promise<Result<void>> {
    const saved = await this.deps.settings.setEffort(effort);
    if (!saved.ok) return saved;
    this.change(shownChatId, { effort }, (session) => {
      session.setEffort(effort);
    });
    return saved;
  }

  /** Files of the chat's own folder, for "@" in the box (F45). */
  async files(
    chatId: string,
    query: string,
  ): Promise<Result<readonly string[]>> {
    const chat = this.chats.get(chatId);
    // A folder removed since is not looked into (S29).
    if (chat === undefined || this.isWithdrawn(chat)) {
      return err("NOT_FOUND", "No such chat");
    }
    return ok(await this.deps.files.list(chat.cwd, query));
  }

  /** The connectors as this chat's process has them; empty when none runs. */
  async connectors(chatId: string): Promise<Result<Reported["connectors"]>> {
    if (!this.chats.has(chatId)) return err("NOT_FOUND", "No such chat");
    return ok((await this.deps.manager.find(chatId)?.connectors()) ?? []);
  }

  /**
   * Claude Code keeps the choice for the chat's repository. Which other chats that
   * covers is its business, so each other process is renewed and reads its own.
   */
  async switchConnector(
    chatId: string,
    name: string,
    isOn: boolean,
  ): Promise<Result<void>> {
    const chat = this.chats.get(chatId);
    const session = this.deps.manager.find(chatId);
    if (chat === undefined || session === undefined) {
      return err("NOT_FOUND", "No Claude Code is running for this chat");
    }
    // Only a name this process gave (S16).
    const listed = await session.connectors();
    if (!listed.some((each) => each.name === name)) {
      return err("NOT_FOUND", "No such connector");
    }
    const switched = await session.switchConnector(name, isOn);
    if (!switched.ok) return switched;
    await this.renewOthers(chatId);
    return switched;
  }

  /** One that is replying finishes, and is renewed at its next send. */
  private async renewOthers(chatId: string): Promise<void> {
    const ended: Promise<void>[] = [];
    for (const [otherId, other] of this.chats) {
      if (otherId === chatId || this.waiting.includes(otherId)) continue;
      // Nothing of an incognito chat could be resumed (F31): it keeps what it has.
      if (other.isIncognito) continue;
      if (this.isBusy(otherId)) this.outdated.add(otherId);
      else ended.push(this.renew(otherId));
    }
    ended.push(this.drop((other) => other.chatId !== chatId));
    await Promise.all(ended);
  }

  /** Names with versions, from the process waiting for its first message. */
  async listModels(): Promise<Result<Catalog>> {
    const waiting = this.deps.manager.find(this.waiting[0] ?? "");
    if (waiting !== undefined) {
      const found = await waiting.catalog();
      // A process that was given a model cannot say what the default is.
      if (found.models.length > 0) this.catalog = { ...this.catalog, ...found };
    }
    return ok(this.catalog);
  }

  /** For the shown chat, those waiting for a first message and later ones. */
  private change(
    shownChatId: string | null,
    part: Partial<Pick<OpenChat, "model" | "effort">>,
    tell: (session: ChatSession) => void,
  ): void {
    // Also one still being made, which has read the old setting.
    const unused = [...this.chats.values()]
      .filter((chat) => !chat.isSaved && !this.used.has(chat.chatId))
      .map((chat) => chat.chatId);
    for (const chatId of new Set([shownChatId, ...unused])) {
      const chat = this.chats.get(chatId ?? "");
      if (chat === undefined) continue;
      this.chats.set(chat.chatId, { ...chat, ...part });
      if (chat.isSaved) this.deps.history.change(chat.chatId, part);
      const session = this.deps.manager.find(chat.chatId);
      if (session !== undefined) tell(session);
    }
  }

  /** The session accepts only an id it is waiting on, and only once (S24). */
  answer(
    chatId: string,
    requestId: string,
    decision: ApprovalDecision,
  ): Result<void> {
    const session = this.deps.manager.find(chatId);
    return session === undefined
      ? err("NOT_FOUND", "No such chat")
      : session.answerApproval(requestId, decision);
  }

  /** Only the file of a pending request, so the window cannot name a path (S24). */
  async currentFile(
    chatId: string,
    requestId: string,
  ): Promise<Result<{ content: string | null }>> {
    const chat = this.chats.get(chatId);
    const path = this.deps.manager.find(chatId)?.pendingFile(requestId);
    if (chat === undefined || path === undefined) {
      return err("NOT_FOUND", "No pending file change");
    }
    const read = await this.deps.files.read(chat.cwd, path);
    return read.ok ? ok({ content: read.value }) : read;
  }

  /** For Undo (F49): a saved chat that is not answering; nothing is sent meanwhile. */
  async whileIdle<T>(
    chatId: string,
    work: (chat: IdleChat) => Promise<Result<T>>,
  ): Promise<Result<T>> {
    await this.showing.get(chatId);
    const chat = this.chats.get(chatId);
    if (
      chat?.isSaved !== true ||
      chat.isIncognito === true ||
      !chat.isResume ||
      this.deleting.has(chatId) ||
      this.isWithdrawn(chat)
    ) {
      return err("NOT_FOUND", "There is nothing to undo");
    }
    if (this.isBusy(chatId) || this.sending.has(chatId)) {
      return err("SESSION_BUSY", "A reply is still in progress");
    }
    const working = (async () => {
      const loaded = await this.deps.history.load(chatId);
      if (!loaded.ok) return loaded;
      return work({
        cwd: chat.cwd,
        events: loaded.value.events,
        rewind: (checkpoint, isDryRun) => {
          // As it is now, not as it was before the history was read: a mode or setting
          // chosen meanwhile must be the one its process starts with (S28).
          const now = this.chats.get(chatId);
          // Quit, deleted or its folder removed meanwhile: nothing starts (S22, S29).
          return now === undefined ||
            this.isQuitting() ||
            this.deleting.has(chatId) ||
            this.isWithdrawn(now)
            ? Promise.resolve(err("NOT_FOUND", "There is nothing to undo"))
            : this.sessionFor(now).rewind(checkpoint, isDryRun);
        },
        abandon: () => void this.deps.manager.release(chatId),
        undone: (checkpoint) => {
          const event = { kind: "files_undone" as const, checkpoint };
          this.deps.history.record(chatId, event);
          this.deps.sink.emit(chatId, event);
        },
      });
    })();
    this.sending.set(chatId, working);
    this.undoing.add(chatId);
    return working.finally(() => {
      this.undoing.delete(chatId);
      this.sending.delete(chatId);
    });
  }

  /** The file of a recorded step, so the window cannot name a path (F46, S13). */
  async stepFile(
    chatId: string,
    toolUseId: string,
  ): Promise<Result<{ cwd: string; path: string }>> {
    let path = this.unsavedSteps.get(chatId)?.get(toolUseId);
    let cwd = this.chats.get(chatId)?.cwd;
    if (path === undefined) {
      const loaded = await this.deps.history.load(chatId);
      if (!loaded.ok) return loaded;
      path = stepPath(loaded.value.events, toolUseId);
      // A chat that can only be read is not in memory; its folder still is.
      if (cwd === undefined) {
        const place = await this.place(loaded.value.record.folderId);
        if (!place.ok) return place;
        cwd = place.value.cwd;
      }
    }
    return path === undefined || cwd === undefined
      ? err("NOT_FOUND", "No such step")
      : ok({ cwd, path });
  }

  /** Undefined for the app's workspace, or a chat or folder that cannot be read. */
  private async folderPath(chatId: string): Promise<string | undefined> {
    const record = await this.deps.history.get(chatId);
    if (!record.ok || record.value.folderId === null) return undefined;
    const stored = await this.deps.folders.get(record.value.folderId);
    return stored.ok ? stored.value.path : undefined;
  }

  /** A saved chat as it was, ready to be continued when that is possible (F9). */
  async open(chatId: string): Promise<Result<OpenedChat>> {
    // Before it is read, so that what is shown is what Claude Code will start from. Never
    // during a turn: the copy would replace what is being said.
    // Nor while one is being sent.
    const isQuiet = !this.isBusy(chatId) && !this.sending.has(chatId);
    if (isQuiet && !this.chats.get(chatId)?.isResume) {
      await this.copyAgain(chatId);
    }
    // Before the events are read: nothing may be awaited after it that could let one
    // arrive unseen.
    const folderPath = await this.folderPath(chatId);
    const loaded = await this.deps.history.load(chatId);
    if (!loaded.ok) return loaded;
    const { record } = loaded.value;
    const state = this.deps.manager.find(chatId)?.state;
    const isLive = state !== undefined && BUSY[state] !== undefined;
    const events = isLive
      ? loaded.value.events
      : this.deps.history.closed(loaded.value.events);
    // A lost session cannot take another message, however recent the chat is.
    if (record.sessionLost) this.chats.delete(chatId);
    let chat = this.chats.get(chatId);
    // Kept, so it can be used again, but shown read-only while withdrawn.
    if (chat !== undefined && this.isWithdrawn(chat)) {
      const restored = await this.restore(chat);
      chat = restored.ok ? this.chats.get(chatId) : undefined;
    }
    // No process until a folder has been chosen and trusted (F34).
    const isWaiting = record.wantedFolder !== null;
    if (!this.chats.has(chatId) && !record.sessionLost && !isWaiting) {
      const removals = this.removalsOf(record.folderId);
      const found = await this.place(record.folderId);
      const addDir = await this.deps.attachments.folder(chatId);
      if (found.ok && addDir.ok) {
        const { sessionId, folderId, mode, model, effort } = record;
        chat = {
          chatId,
          sessionId,
          folderId,
          projectId: record.projectId,
          removals,
          ...(await this.instructionsOf(record.projectId)),
          ...found.value,
          addDir: addDir.value,
          mode,
          model,
          effort,
          // An imported chat has replies before its own session exists (F34).
          isResume:
            record.copyOf === null &&
            (record.isHeld === true || events.some(hasTranscript)),
          ...(record.copyOf === null
            ? {}
            : { forkFrom: record.copyOf.sessionId }),
          isSaved: true,
        };
        // The last wait: the mode chosen since may ask more than the saved one.
        const current = await this.deps.settings.get();
        chat = this.chats.get(chatId) ?? {
          ...chat,
          isMemoryOff: withoutMemory(false, current.isMemoryOn),
          mode: stricter(mode, current.mode),
        };
        if (!this.deleting.has(chatId)) {
          this.chats.set(chatId, chat);
          this.deps.history.change(chatId, { mode: chat.mode });
        }
      }
    }
    if (this.deleting.has(chatId)) return err("NOT_FOUND", "No such chat");
    // Removed during one of the waits above: shown, but nothing starts (S29).
    if (chat !== undefined && this.isWithdrawn(chat)) chat = undefined;
    // Started now: a lost session says so at once (F9), and a reply comes sooner.
    if (chat?.isResume === true && !record.sessionLost) {
      this.sessionFor(chat).warm();
    }
    return ok({
      title: record.title,
      folderId: record.folderId,
      ...(folderPath === undefined ? {} : { folderPath }),
      events,
      status: (state === undefined ? undefined : BUSY[state]) ?? "idle",
      mode: chat?.mode ?? record.mode,
      isReadOnly: chat === undefined || record.sessionLost,
      ...(record.wantedFolder === null || record.sessionLost
        ? {}
        : { wantedFolder: record.wantedFolder }),
    });
  }

  /** The folder an imported chat is to continue in (F34, S29). */
  async setFolder(chatId: string, folderId: string): Promise<Result<void>> {
    const record = await this.deps.history.get(chatId);
    if (!record.ok) return record;
    if (record.value.wantedFolder === null) {
      return err("NOT_FOUND", "That chat has a folder");
    }
    const found = await this.place(folderId);
    return found.ok ? this.deps.history.setFolder(chatId, folderId) : found;
  }

  async delete(chatId: string): Promise<Result<void>> {
    const chat = this.chats.get(chatId);
    if (chat?.isIncognito === true) return this.discard(chatId);
    // Before the first wait, so no send or open can start it again.
    this.deleting.add(chatId);
    // Released first, so what the dying process says is saved before the folder goes.
    await this.deps.manager.release(chatId);
    this.chats.delete(chatId);
    // Or the copy would put the folder back after it is removed (S40).
    await this.sending.get(chatId);
    await this.showing.get(chatId);
    const removed = await this.deps.history.remove(chatId);
    if (!removed.ok) this.deleting.delete(chatId);
    return removed;
  }

  /** Nothing of an incognito chat stays behind (F31). */
  private async discard(chatId: string): Promise<Result<void>> {
    this.deleting.add(chatId);
    await this.deps.manager.release(chatId);
    await this.sending.get(chatId);
    await this.showing.get(chatId);
    const removed = await this.deps.attachments.discard(chatId);
    this.unsavedSteps.delete(chatId);
    // Kept on failure, so quitting tries again.
    if (removed.ok) this.chats.delete(chatId);
    return removed;
  }

  /** Nothing to add for no project, one since deleted, or empty text. */
  private async instructionsOf(
    projectId: string | null,
  ): Promise<{ instructions?: string }> {
    const settings = await this.deps.settings.get();
    const name = settings.name.trim();
    const found =
      projectId === null ? null : await this.deps.projects.get(projectId);
    const project = found?.ok === true ? found.value.instructions : "";
    const text = [
      name === "" ? "" : `The user wants to be called ${name}.`,
      settings.work === "" ? "" : `The user's work: ${settings.work}.`,
      settings.instructions.trim(),
      settings.replyLanguage === ""
        ? ""
        : `Reply in this language: ${settings.replyLanguage}.`,
      project.trim(),
    ]
      .filter((part) => part !== "")
      .join("\n\n");
    return text === "" ? {} : { instructions: text };
  }

  /** Where a chat runs and with which claude.exe, if the folder may be used (S29). */
  private async place(
    folderId: string | null,
  ): Promise<Result<{ cwd: string; executable: string }>> {
    const folder =
      folderId === null
        ? await this.deps.workspace.ensure()
        : await this.trustedPath(folderId);
    if (!folder.ok) return folder;
    const found = await this.deps.locator.locate(folder.value);
    return found.ok
      ? ok({ cwd: folder.value, executable: found.value.path })
      : found;
  }

  private async trustedPath(folderId: string): Promise<Result<string>> {
    const folder = await this.deps.folders.get(folderId);
    if (!folder.ok) return folder;
    // Removing a folder takes its trust back (S29).
    if (!folder.value.trusted || folder.value.isRemoved === true) {
      return err("FOLDER_NOT_TRUSTED", "The folder is not trusted");
    }
    return (await this.deps.files.isFolder(folder.value.path))
      ? ok(folder.value.path)
      : err("NOT_FOUND", "The folder is gone");
  }

  async send(
    chatId: string,
    text: string,
    attachmentIds: readonly string[] = [],
    /** The terminal session of an imported chat has just been looked at (F34). */
    isChecked = false,
  ): Promise<Result<void>> {
    // The last answer's cards go in before this message.
    const showing = this.showing.get(chatId);
    if (showing !== undefined) await showing;
    // Quit during that wait: nothing may start after the processes are ended (S22).
    if (this.isQuitting()) return err("SESSION_BUSY", "The app is closing");
    // Before anything that would replace the process an Undo is using.
    if (this.undoing.has(chatId)) {
      return err("SESSION_BUSY", "Files are being put back");
    }
    const chat = this.chats.get(chatId);
    if (chat === undefined || this.deleting.has(chatId)) {
      return err("NOT_FOUND", "No such chat");
    }
    if (this.isWithdrawn(chat)) {
      const restored = await this.restore(chat);
      return restored.ok
        ? this.send(chatId, text, attachmentIds, isChecked)
        : restored;
    }
    if (chat.forkFrom !== undefined && !chat.isResume && !isChecked) {
      const checked = await this.checkCopy(chatId);
      // From the top: it may have been deleted, withdrawn or changed meanwhile.
      return checked.ok
        ? this.send(chatId, text, attachmentIds, true)
        : checked;
    }
    if (this.waiting.includes(chatId)) {
      this.waiting = this.waiting.filter((id) => id !== chatId);
      this.deps.manager.keep(this.waiting);
    }
    if (!this.isBusy(chatId) && this.outdated.delete(chatId)) {
      // Gone from the manager at once; the old process ends by itself.
      void this.renew(chatId);
      // From the top, with the chat as it is now.
      return this.send(chatId, text, attachmentIds, isChecked);
    }
    const session = this.sessionFor(chat);
    const isBusy = session.state !== "idle" && session.state !== "stopped";
    if (isBusy || this.sending.has(chatId)) {
      return err("SESSION_BUSY", "A reply is still in progress");
    }
    // Its first message: another takes its place, while this one is answered.
    const isFirst = !this.used.has(chatId);
    this.used.add(chatId);
    this.asked.set(chatId, this.deps.clock.now());
    if (this.shown === chatId) this.shown = undefined;
    if (attachmentIds.length === 0) {
      this.save(chat, text);
      const sent = session.send({ text, images: [], ...checkpointFor(chat) });
      // Or it would count as still answering (F41).
      if (!sent.ok) this.asked.delete(chatId);
      if (isFirst) void this.fill();
      return sent;
    }
    const placing = this.deps.attachments.place(chatId, attachmentIds);
    this.sending.set(chatId, placing);
    const placed = await placing.finally(() => this.sending.delete(chatId));
    if (!placed.ok) {
      this.asked.delete(chatId);
      return placed;
    }
    // Read again: the mode may have changed, or the chat been deleted, meanwhile.
    const current = this.chats.get(chatId);
    if (current === undefined || this.deleting.has(chatId)) {
      return err("NOT_FOUND", "No such chat");
    }
    // Removed while the files were copied.
    if (this.isWithdrawn(current)) {
      return err("FOLDER_NOT_TRUSTED", "The folder was removed");
    }
    const { images, files, summaries } = placed.value;
    this.save(current, text.trim() === "" ? (summaries[0]?.name ?? "") : text);
    const sent = this.sessionFor(current).send({
      text,
      images,
      files,
      attachments: summaries,
      ...checkpointFor(current),
    });
    if (isFirst) void this.fill();
    return sent;
  }

  /** Held in `sending`, so that a second send cannot start during the wait. */
  private async checkCopy(chatId: string): Promise<Result<void>> {
    if (this.sending.has(chatId) || this.isBusy(chatId)) {
      return err("SESSION_BUSY", "A reply is still in progress");
    }
    const checking = this.copyAgain(chatId);
    this.sending.set(chatId, checking);
    const checked = await checking.finally(() => this.sending.delete(chatId));
    if (!checked.ok && checked.error.code === "SESSION_LOST") {
      this.chats.delete(chatId);
    }
    return checked;
  }

  /** One at a time for a chat, so that opening and sending never both replace it. */
  private copyAgain(chatId: string): Promise<Result<void>> {
    const running = this.copying.get(chatId);
    if (running !== undefined) return running;
    const copying = refreshCopy(this.deps, chatId)
      .then((copied) => {
        // A process started from the old copy does not know the new part.
        if (!copied.ok && copied.error.code === "CHAT_CHANGED") {
          void this.deps.manager.release(chatId);
        }
        return copied;
      })
      .finally(() => this.copying.delete(chatId));
    this.copying.set(chatId, copying);
    return copying;
  }

  /** Puts the chat in the history with its first message. */
  private save(chat: OpenChat, title: string): void {
    const current = this.chats.get(chat.chatId) ?? chat;
    if (current.isSaved || current.isIncognito === true) return;
    this.chats.set(chat.chatId, { ...current, isSaved: true });
    const { chatId, sessionId, folderId, projectId, mode, model, effort } =
      current;
    this.deps.history.begin(
      { chatId, sessionId, folderId, projectId, mode, model, effort },
      title,
    );
  }

  stop(chatId: string): Result<void> {
    if (!this.chats.has(chatId)) return err("NOT_FOUND", "No such chat");
    this.deps.manager.find(chatId)?.stop();
    return ok(undefined);
  }

  private sessionFor(chat: OpenChat): ChatSession {
    const existing = this.deps.manager.find(chat.chatId);
    if (existing !== undefined) return existing;
    let start = chat;
    // Each start from the terminal session takes a new id, saved before it (F34).
    if (chat.forkFrom !== undefined && !chat.isResume) {
      start = { ...chat, sessionId: crypto.randomUUID() };
      this.chats.set(chat.chatId, start);
      this.deps.history.change(chat.chatId, { sessionId: start.sessionId });
    }
    const session = this.deps.manager.acquire(start, start.executable);
    session.onEvent((said) => {
      const event = this.deps.history.stamp(said);
      let current = this.chats.get(chat.chatId);
      if (event.kind === "mode_changed" && current !== undefined) {
        current = { ...current, mode: event.mode };
        this.chats.set(chat.chatId, current);
      }
      // Claude Code holds the session from its first line, also when no word of a reply
      // comes: the process may then end at any time. An imported chat is copied again
      // instead, until there is a reply (F34).
      // Nothing of an incognito chat is on disk to resume (F31).
      const isHeld =
        session.isResumable &&
        current?.forkFrom === undefined &&
        current?.isIncognito !== true;
      if (isHeld && current !== undefined && !current.isResume) {
        current = { ...current, isResume: true };
        this.chats.set(chat.chatId, current);
        if (current.isSaved) {
          this.deps.history.change(chat.chatId, { isHeld: true });
        }
      }
      // The CLI has the session now, so a later start must resume it.
      if (hasTranscript(event) && current !== undefined) {
        const { forkFrom, ...own } = current;
        // Claude Code has its own session now, whatever resumed it (F9, F34).
        if (forkFrom !== undefined) {
          this.deps.history.change(chat.chatId, { copyOf: null });
        }
        this.chats.set(chat.chatId, { ...own, isResume: true });
      }
      if (current?.isSaved === true) {
        this.deps.history.record(chat.chatId, event);
      } else if (current?.isIncognito === true && event.kind === "tool_call") {
        this.holdStep(chat.chatId, event);
      }
      this.note(chat.chatId, event);
      this.deps.sink.emit(chat.chatId, event);
      if (event.kind === "turn_end") {
        this.queueMade(chat.chatId);
      }
    });
    return session;
  }

  /** An incognito chat has no file of events, so its steps' paths stay in memory. */
  private holdStep(chatId: string, event: ChatEvent): void {
    const path =
      event.kind === "tool_call" && stepPath([event], event.toolUseId);
    if (event.kind !== "tool_call" || typeof path !== "string") return;
    const steps = this.unsavedSteps.get(chatId) ?? new Map<string, string>();
    this.unsavedSteps.set(chatId, steps.set(event.toolUseId, path));
  }

  /** Which files the running answer writes, under which checkpoint (F49). */
  private note(chatId: string, event: ChatEvent): void {
    if (event.kind === "user_message") {
      this.writing.delete(chatId);
      const { checkpoint } = event;
      if (checkpoint !== undefined) {
        const calls = new Map<string, string>();
        this.writing.set(chatId, { checkpoint, calls, left: new Map() });
      }
    }
    const written = this.writing.get(chatId);
    const cwd = this.chats.get(chatId)?.cwd;
    if (written === undefined || cwd === undefined) return;
    if (event.kind === "tool_call") {
      const path = event.input["file_path"];
      if (WRITES.has(event.toolName) && typeof path === "string") {
        written.calls.set(event.toolUseId, path);
      }
    }
    // Only a write that happened, and as it left the file: a denied one records nothing,
    // or the user's own change would pass for Claude's.
    if (event.kind !== "tool_result" || event.isError || event.denied) return;
    const path = written.calls.get(event.toolUseId);
    if (path !== undefined) {
      written.left.set(path, this.deps.files.digest(cwd, path));
    }
  }

  /** How the answer left them, so that Undo can tell a later change from its own. */
  private async recordLeft(chatId: string, written: Written): Promise<void> {
    const chat = this.chats.get(chatId);
    if (chat?.isSaved !== true || this.deleting.has(chatId)) return;
    const files = [];
    for (const [path, digest] of written.left) {
      const now = await digest;
      // One that cannot be checked has no record, so Undo will not touch it.
      if (now.ok) files.push({ path, sha256: now.value });
    }
    if (files.length === 0 || this.deleting.has(chatId)) return;
    const { checkpoint } = written;
    this.deps.history.record(chatId, { kind: "files_left", checkpoint, files });
  }

  /** After any copy still running, so that waiting for the last waits for all. */
  private queueMade(chatId: string): void {
    const before = this.showing.get(chatId) ?? Promise.resolve();
    const written = this.writing.get(chatId);
    this.writing.delete(chatId);
    const showing: Promise<void> = before
      .then(() => this.showMade(chatId))
      .then(() =>
        written === undefined || written.left.size === 0
          ? undefined
          : this.recordLeft(chatId, written),
      )
      .finally(() => {
        if (this.showing.get(chatId) === showing) this.showing.delete(chatId);
      });
    this.showing.set(chatId, showing);
  }

  /**
   * Whether an incognito chat answered in this folder since then: what was written there
   * may be its own, which a saved chat must not keep (F31).
   */
  private wasUsedUnseen(cwd: string, since: Date): boolean {
    return (
      [...this.unseen].some(
        ([folder, ended]) =>
          // With the same slack as the file times are read with.
          ended.getTime() >= since.getTime() - SLACK_MS && overlap(folder, cwd),
      ) ||
      [...this.asked.keys()].some((chatId) => {
        const chat = this.chats.get(chatId);
        return chat?.isIncognito === true && overlap(chat.cwd, cwd);
      })
    );
  }

  /** The documents written in the chat's folder while it answered (F41). */
  private async showMade(chatId: string): Promise<void> {
    const since = this.asked.get(chatId);
    const { cwd, isIncognito } = this.chats.get(chatId) ?? {};
    this.asked.delete(chatId);
    if (since === undefined || cwd === undefined) return;
    if (isIncognito === true) this.unseen.set(cwd, this.deps.clock.now());
    else if (this.wasUsedUnseen(cwd, since)) return;
    if (this.deleting.has(chatId)) return;
    const files = [];
    for (const path of await this.deps.madeSince(cwd, since)) {
      if (this.deleting.has(chatId)) return;
      const kept = await this.deps.attachments.keep(chatId, path, cwd);
      // One too large or unreadable has no card; it is still in the folder.
      if (kept.ok) files.push(kept.value);
    }
    const chat = this.chats.get(chatId);
    if (files.length === 0 || chat === undefined) return;
    if (this.deleting.has(chatId)) return;
    const event = { kind: "made_files" as const, files };
    if (chat.isSaved) this.deps.history.record(chatId, event);
    this.deps.sink.emit(chatId, event);
  }
}
