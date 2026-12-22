import { isAbsolute, relative } from "node:path";
import { err, ok, type Result } from "../../shared/errors";
import type {
  ChatSession,
  ClaudeLocator,
  EventSink,
  FolderStore,
  SessionChat,
  SessionManager,
} from "../ports";

export interface ChatServiceDependencies {
  readonly folders: FolderStore;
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

  async create(folderId: string): Promise<Result<{ chatId: string }>> {
    const folder = await this.deps.folders.get(folderId);
    if (!folder.ok) return folder;
    if (!folder.value.trusted) {
      return err("FOLDER_NOT_TRUSTED", "The folder is not trusted");
    }
    const found = await this.deps.locator.locate();
    if (!found.ok) return found;
    const { path: executable } = found.value;
    const cwd = folder.value.path;
    // S19: never run a claude.exe that sits inside the chat's own folder.
    if (isInside(cwd, executable)) {
      return err("FOLDER_NOT_TRUSTED", "The folder contains claude.exe");
    }
    const chatId = crypto.randomUUID();
    const sessionId = crypto.randomUUID();
    this.chats.set(chatId, { chatId, sessionId, cwd, executable });
    return ok({ chatId });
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

/** `path.relative` ignores case on Windows. */
function isInside(folder: string, file: string): boolean {
  const from = relative(folder, file);
  return from !== "" && !from.startsWith("..") && !isAbsolute(from);
}
