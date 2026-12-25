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
  TextFiles,
  Workspace,
} from "../ports";

export interface ChatServiceDependencies {
  readonly folders: FolderStore;
  readonly projects: ProjectStore;
  readonly workspace: Workspace;
  readonly settings: SettingsStore;
  readonly files: TextFiles;
  readonly locator: ClaudeLocator;
  readonly manager: SessionManager;
  readonly sink: EventSink;
  readonly history: ChatHistory;
  readonly attachments: Attachments;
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
  /** Never goes in the history, and is discarded when left (F31). */
  readonly isIncognito?: boolean;
}

/** Incognito keeps nothing, so it neither reads nor writes memory (F31). */
const withoutMemory = (isIncognito: boolean | undefined, isMemoryOn: boolean) =>
  isIncognito === true || !isMemoryOn;

/** The chats in use. Saved ones can be opened again from the history. */
export class ChatService {
  private readonly chats = new Map<string, OpenChat>();

  /** The one started chat that has had no message yet (02 §3). */
  private unused: string | undefined;
  private requests = 0;
  private catalog: Catalog = { models: [] };
  /** Nothing may start or reopen these; ids are never used again. */
  /** Were replying when the memory setting changed. */
  private readonly outdated = new Set<string>();
  private readonly deleting = new Set<string>();
  /** Copying attachments takes a moment; a second send must not slip in. */
  private readonly sending = new Map<string, Promise<unknown>>();

  constructor(private readonly deps: ChatServiceDependencies) {}

  /** A null folder is the app's own workspace, which needs no trust prompt (S29). */
  async create(
    folderId: string | null,
    projectId: string | null = null,
    isIncognito = false,
    heldChatId: string | null = null,
  ): Promise<Result<{ chatId: string }>> {
    const request = ++this.requests;
    const held = this.chats.get(heldChatId ?? "");
    if (
      held?.folderId === folderId &&
      held.projectId === projectId &&
      held.isIncognito === isIncognito &&
      (await this.isStillFit(held))
    ) {
      return ok({ chatId: held.chatId });
    }
    const added = await this.add(folderId, projectId, isIncognito);
    if (!added.ok) return added;
    const { chatId } = added.value;
    // A slow, older request must not stop the process of a newer one.
    if (request === this.requests) await this.warm(added.value);
    return ok({ chatId });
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
    const state = this.deps.manager.find(chatId)?.state;
    return state !== undefined && BUSY[state] !== undefined;
  }

  private async add(
    folderId: string | null,
    projectId: string | null,
    isIncognito = false,
  ): Promise<Result<OpenChat>> {
    const found = await this.place(folderId);
    if (!found.ok) return found;
    const chatId = crypto.randomUUID();
    const sessionId = crypto.randomUUID();
    const addDir = await this.deps.attachments.folder(chatId);
    if (!addDir.ok) return addDir;
    const instructions = await this.instructionsOf(projectId);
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
      mode,
      model,
      effort,
    };
    this.chats.set(chatId, chat);
    return ok(chat);
  }

  /** At quit: chats started ahead and incognito ones leave nothing behind. */
  async close(): Promise<void> {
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
    return (
      chat.isMemoryOff === withoutMemory(chat.isIncognito, isMemoryOn) &&
      place.ok &&
      place.value.cwd === chat.cwd &&
      place.value.executable === chat.executable &&
      instructions === chat.instructions &&
      this.unused === chat.chatId &&
      this.deps.manager.find(chat.chatId)?.state === "idle"
    );
  }

  /** What it was started with has changed; the next chat starts its own. */
  async dropWaiting(): Promise<void> {
    const waiting = this.unused;
    this.unused = undefined;
    if (waiting !== undefined) await this.deps.manager.release(waiting);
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
      else ended.push(this.deps.manager.release(chatId));
    }
    await Promise.all(ended);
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

  /** Names with versions, from the process waiting for its first message. */
  async listModels(): Promise<Result<Catalog>> {
    const waiting = this.deps.manager.find(this.unused ?? "");
    if (waiting !== undefined) {
      const found = await waiting.catalog();
      // A process that was given a model cannot say what the default is.
      if (found.models.length > 0) this.catalog = { ...this.catalog, ...found };
    }
    return ok(this.catalog);
  }

  /** For the shown chat, the one waiting for its first message and later ones. */
  private change(
    shownChatId: string | null,
    part: Partial<Pick<OpenChat, "model" | "effort">>,
    tell: (session: ChatSession) => void,
  ): void {
    for (const chatId of new Set([shownChatId, this.unused])) {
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

  /** A saved chat as it was, ready to be continued when that is possible (F9). */
  async open(chatId: string): Promise<Result<OpenedChat>> {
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
    if (chat === undefined && !record.sessionLost) {
      const found = await this.place(record.folderId);
      const addDir = await this.deps.attachments.folder(chatId);
      if (found.ok && addDir.ok) {
        const { sessionId, folderId, mode, model, effort } = record;
        chat = {
          chatId,
          sessionId,
          folderId,
          projectId: record.projectId,
          ...(await this.instructionsOf(record.projectId)),
          ...found.value,
          addDir: addDir.value,
          mode,
          model,
          effort,
          isResume: events.some(hasTranscript),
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
    // Started now: a lost session says so at once (F9), and a reply comes sooner.
    if (chat?.isResume === true && !record.sessionLost) {
      this.sessionFor(chat).warm();
    }
    return ok({
      title: record.title,
      folderId: record.folderId,
      events,
      status: (state === undefined ? undefined : BUSY[state]) ?? "idle",
      mode: chat?.mode ?? record.mode,
      isReadOnly: chat === undefined || record.sessionLost,
    });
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
    const removed = await this.deps.history.remove(chatId);
    if (!removed.ok) this.deleting.delete(chatId);
    return removed;
  }

  /** Nothing of an incognito chat stays behind (F31). */
  private async discard(chatId: string): Promise<Result<void>> {
    this.deleting.add(chatId);
    await this.deps.manager.release(chatId);
    await this.sending.get(chatId);
    const removed = await this.deps.attachments.discard(chatId);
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
    if (!folder.value.trusted) {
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
  ): Promise<Result<void>> {
    const chat = this.chats.get(chatId);
    if (chat === undefined || this.deleting.has(chatId)) {
      return err("NOT_FOUND", "No such chat");
    }
    if (this.unused === chatId) this.unused = undefined;
    if (!this.isBusy(chatId) && this.outdated.delete(chatId)) {
      // Gone from the manager at once; the old process ends by itself.
      void this.deps.manager.release(chatId);
    }
    const session = this.sessionFor(chat);
    const isBusy = session.state !== "idle" && session.state !== "stopped";
    if (isBusy || this.sending.has(chatId)) {
      return err("SESSION_BUSY", "A reply is still in progress");
    }
    if (attachmentIds.length === 0) {
      this.save(chat, text);
      return session.send({ text, images: [] });
    }
    const placing = this.deps.attachments.place(chatId, attachmentIds);
    this.sending.set(chatId, placing);
    const placed = await placing.finally(() => this.sending.delete(chatId));
    if (!placed.ok) return placed;
    // Read again: the mode may have changed, or the chat been deleted, meanwhile.
    const current = this.chats.get(chatId);
    if (current === undefined || this.deleting.has(chatId)) {
      return err("NOT_FOUND", "No such chat");
    }
    const { images, files, summaries } = placed.value;
    this.save(current, text.trim() === "" ? (summaries[0]?.name ?? "") : text);
    return this.sessionFor(current).send({
      text,
      images,
      files,
      attachments: summaries,
    });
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

  private async warm(chat: OpenChat): Promise<void> {
    const previous = this.unused;
    this.unused = chat.chatId;
    this.sessionFor(chat).warm();
    // Only its process goes: another window may still send to it (F29).
    // Its folder is removed at quit.
    if (previous !== undefined) await this.deps.manager.release(previous);
  }

  private sessionFor(chat: OpenChat): ChatSession {
    const existing = this.deps.manager.find(chat.chatId);
    if (existing !== undefined) return existing;
    const session = this.deps.manager.acquire(chat, chat.executable);
    session.onEvent((said) => {
      const event = this.deps.history.stamp(said);
      const current = this.chats.get(chat.chatId);
      if (event.kind === "mode_changed" && current !== undefined) {
        this.chats.set(chat.chatId, { ...current, mode: event.mode });
      }
      // The CLI has the session now, so a later start must resume it.
      if (hasTranscript(event) && current?.isResume === false) {
        this.chats.set(chat.chatId, { ...current, isResume: true });
      }
      if (current?.isSaved === true) {
        this.deps.history.record(chat.chatId, event);
      }
      this.deps.sink.emit(chat.chatId, event);
    });
    return session;
  }
}
