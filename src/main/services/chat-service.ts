import { err, ok, type Result } from "../../shared/errors";
import type {
  ChatSession,
  ClaudeLocator,
  EventSink,
  FolderStore,
  SessionChat,
  SessionManager,
  Workspace,
} from "../ports";

export interface ChatServiceDependencies {
  readonly folders: FolderStore;
  readonly workspace: Workspace;
  readonly locator: ClaudeLocator;
  readonly manager: SessionManager;
  readonly sink: EventSink;
}

interface OpenChat extends SessionChat {
  readonly executable: string;
}

/** Chats live in memory until the store arrives in Phase 4. */
export class ChatService {
  private readonly chats = new Map<string, OpenChat>();

  constructor(private readonly deps: ChatServiceDependencies) {}

  /** A null folder is the app's own workspace, which needs no trust prompt (S29). */
  async create(folderId: string | null): Promise<Result<{ chatId: string }>> {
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
    this.chats.set(chatId, { chatId, sessionId, cwd, executable });
    return ok({ chatId });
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
    return this.sessionFor(chat).send({ text, images: [] });
  }

  stop(chatId: string): Result<void> {
    if (!this.chats.has(chatId)) return err("NOT_FOUND", "No such chat");
    this.deps.manager.find(chatId)?.stop();
    return ok(undefined);
  }

  private sessionFor(chat: OpenChat): ChatSession {
    const existing = this.deps.manager.find(chat.chatId);
    if (existing !== undefined) return existing;
    const session = this.deps.manager.acquire(chat, chat.executable);
    session.onEvent((event) => {
      this.deps.sink.emit(chat.chatId, event);
    });
    return session;
  }
}
