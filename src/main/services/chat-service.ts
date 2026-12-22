import type {
  ApprovalDecision,
  Catalog,
  ChatEvent,
  EffortChoice,
  ModelChoice,
  PermissionMode,
} from "../../shared/chat";
import { err, ok, type Result } from "../../shared/errors";
import type {
  ChatSession,
  ClaudeLocator,
  EventSink,
  FolderStore,
  SessionChat,
  SessionManager,
  SettingsStore,
  TextFiles,
  Workspace,
} from "../ports";

export interface ChatServiceDependencies {
  readonly folders: FolderStore;
  readonly workspace: Workspace;
  readonly settings: SettingsStore;
  readonly files: TextFiles;
  readonly locator: ClaudeLocator;
  readonly manager: SessionManager;
  readonly sink: EventSink;
}

const hasTranscript = (event: ChatEvent) =>
  event.kind === "assistant_text" ||
  event.kind === "tool_call" ||
  (event.kind === "turn_end" && event.outcome === "done");

interface OpenChat extends SessionChat {
  readonly executable: string;
}

/** Chats live in memory until the store arrives in Phase 4. */
export class ChatService {
  private readonly chats = new Map<string, OpenChat>();

  /** The one started chat that has had no message yet (02 §3). */
  private unused: string | undefined;
  private requests = 0;
  private catalog: Catalog = { models: [] };

  constructor(private readonly deps: ChatServiceDependencies) {}

  /** A null folder is the app's own workspace, which needs no trust prompt (S29). */
  async create(folderId: string | null): Promise<Result<{ chatId: string }>> {
    const request = ++this.requests;
    const folder =
      folderId === null
        ? await this.deps.workspace.ensure()
        : await this.trustedPath(folderId);
    if (!folder.ok) return folder;
    const cwd = folder.value;
    const found = await this.deps.locator.locate(cwd);
    if (!found.ok) return found;
    const { path: executable } = found.value;
    const chatId = crypto.randomUUID();
    const sessionId = crypto.randomUUID();
    // Last wait before the chat is registered, so a later mode change reaches it.
    const settings = await this.deps.settings.get();
    const chat = {
      chatId,
      sessionId,
      cwd,
      executable,
      isResume: false,
      ...settings,
    };
    this.chats.set(chatId, chat);
    // A slow, older request must not stop the process of a newer one.
    if (request === this.requests) await this.warm(chat);
    return ok({ chatId });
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
    }
    return saved;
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
    part: Partial<OpenChat>,
    tell: (session: ChatSession) => void,
  ): void {
    for (const chatId of new Set([shownChatId, this.unused])) {
      const chat = this.chats.get(chatId ?? "");
      if (chat === undefined) continue;
      this.chats.set(chat.chatId, { ...chat, ...part });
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

  private async trustedPath(folderId: string): Promise<Result<string>> {
    const folder = await this.deps.folders.get(folderId);
    if (!folder.ok) return folder;
    return folder.value.trusted
      ? ok(folder.value.path)
      : err("FOLDER_NOT_TRUSTED", "The folder is not trusted");
  }

  send(chatId: string, text: string): Result<void> {
    const chat = this.chats.get(chatId);
    if (chat === undefined) return err("NOT_FOUND", "No such chat");
    if (this.unused === chatId) this.unused = undefined;
    return this.sessionFor(chat).send({ text, images: [] });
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
    if (previous === undefined) return;
    this.chats.delete(previous);
    await this.deps.manager.release(previous);
  }

  private sessionFor(chat: OpenChat): ChatSession {
    const existing = this.deps.manager.find(chat.chatId);
    if (existing !== undefined) return existing;
    const session = this.deps.manager.acquire(chat, chat.executable);
    session.onEvent((event) => {
      const current = this.chats.get(chat.chatId);
      if (event.kind === "mode_changed" && current !== undefined) {
        this.chats.set(chat.chatId, { ...current, mode: event.mode });
      }
      // The CLI has the session now, so a later start must resume it.
      if (hasTranscript(event) && current?.isResume === false) {
        this.chats.set(chat.chatId, { ...current, isResume: true });
      }
      this.deps.sink.emit(chat.chatId, event);
    });
    return session;
  }
}
