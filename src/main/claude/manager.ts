import type {
  ChatSession,
  Logger,
  SessionChat,
  SessionManager,
  TransportFactory,
} from "../ports";
import { Session } from "./session";

/** One session per chat. The idle and limit rules of 02 §3 arrive with Phase 4. */
export class DefaultSessionManager implements SessionManager {
  private readonly sessions = new Map<string, ChatSession>();

  constructor(
    private readonly factoryFor: (executable: string) => TransportFactory,
    private readonly logger: Logger,
  ) {}

  acquire(chat: SessionChat, executable: string): ChatSession {
    const existing = this.sessions.get(chat.chatId);
    if (existing !== undefined) return existing;
    const session = new Session(
      this.factoryFor(executable),
      {
        cwd: chat.cwd,
        sessionId: chat.sessionId,
        isResume: false,
        mode: chat.mode,
        model: chat.model,
        effort: chat.effort,
        addDir: undefined,
      },
      this.logger,
    );
    this.sessions.set(chat.chatId, session);
    return session;
  }

  find(chatId: string): ChatSession | undefined {
    return this.sessions.get(chatId);
  }

  async release(chatId: string): Promise<void> {
    const session = this.sessions.get(chatId);
    this.sessions.delete(chatId);
    await session?.dispose();
  }

  async disposeAll(): Promise<void> {
    const sessions = [...this.sessions.values()];
    this.sessions.clear();
    await Promise.all(sessions.map((session) => session.dispose()));
  }
}
