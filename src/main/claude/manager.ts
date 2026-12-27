import type {
  ChatSession,
  Logger,
  SessionChat,
  SessionManager,
  Timers,
  TransportFactory,
} from "../ports";
import { Session } from "./session";

const IDLE_MS = 10 * 60 * 1000;
const MAX_SESSIONS = 3;

interface Running {
  readonly session: ChatSession;
  lastActive: number;
  cancel: () => void;
}

/** Mid-reply or waiting for the user: never stopped to make room or for idling. */
const isBusy = ({ state, isRewinding }: ChatSession) =>
  isRewinding || (state !== "idle" && state !== "stopped");

/** One session per chat, within the limits of 02 §3. */
export class DefaultSessionManager implements SessionManager {
  private readonly sessions = new Map<string, Running>();
  /** Processes on their way out, which quitting must still wait for. */
  private readonly stopping = new Set<Promise<void>>();
  /** Waiting for a first message: outside the idle rule and the limit (02 §3). */
  private kept: ReadonlySet<string> = new Set();

  constructor(
    private readonly factoryFor: (executable: string) => TransportFactory,
    private readonly logger: Logger,
    private readonly timers: Timers,
    /** The app's own Python, told to every chat (S50). */
    private readonly python?: string,
  ) {}

  acquire(chat: SessionChat, executable: string): ChatSession {
    const existing = this.sessions.get(chat.chatId);
    if (existing !== undefined) return existing.session;
    if (!this.kept.has(chat.chatId)) this.trim(MAX_SESSIONS - 1);
    const session = new Session(
      this.factoryFor(executable),
      {
        cwd: chat.cwd,
        sessionId: chat.sessionId,
        isResume: chat.isResume,
        mode: chat.mode,
        model: chat.model,
        effort: chat.effort,
        addDir: chat.addDir,
        ...(chat.forkFrom === undefined ? {} : { forkFrom: chat.forkFrom }),
        isIncognito: chat.isIncognito === true,
        isMemoryOff: chat.isMemoryOff === true,
        ...(this.python === undefined ? {} : { python: this.python }),
        ...(chat.instructions === undefined
          ? {}
          : { instructions: chat.instructions }),
      },
      this.logger,
    );
    const running: Running = { session, lastActive: 0, cancel: () => {} };
    this.sessions.set(chat.chatId, running);
    this.touch(chat.chatId, running);
    session.onEvent(() => {
      this.touch(chat.chatId, running);
    });
    return session;
  }

  find(chatId: string): ChatSession | undefined {
    return this.sessions.get(chatId)?.session;
  }

  async release(chatId: string): Promise<void> {
    const running = this.sessions.get(chatId);
    this.sessions.delete(chatId);
    running?.cancel();
    if (running === undefined) return;
    const stopped = running.session.dispose();
    this.stopping.add(stopped);
    await stopped.finally(() => this.stopping.delete(stopped));
  }

  keep(chatIds: readonly string[]): void {
    const before = this.kept;
    this.kept = new Set(chatIds);
    for (const chatId of before) {
      const taken = this.sessions.get(chatId);
      if (this.kept.has(chatId) || taken === undefined) continue;
      // It is in use from now on, so it is not the oldest, whenever it started.
      this.touch(chatId, taken);
      this.trim(MAX_SESSIONS, chatId);
    }
  }

  denyPending(): void {
    for (const { session } of this.sessions.values()) session.denyPending();
  }

  async disposeAll(): Promise<void> {
    for (const chatId of [...this.sessions.keys()]) void this.release(chatId);
    await Promise.all(this.stopping);
  }

  /** Restarts the chat's idle clock. */
  private touch(chatId: string, running: Running): void {
    // A disposed session still reports; it must not start a new clock.
    if (this.sessions.get(chatId) !== running) return;
    running.cancel();
    running.lastActive = this.timers.now();
    running.cancel = this.timers.after(IDLE_MS, () => {
      if (this.kept.has(chatId) || isBusy(running.session)) {
        this.touch(chatId, running);
      } else void this.release(chatId);
    });
  }

  /** Stops the one idle longest when more than `limit` are counted. */
  private trim(limit: number, spare?: string): void {
    const counted = [...this.sessions].filter(([id]) => !this.kept.has(id));
    if (counted.length <= limit) return;
    // shortcut: with all three busy a fourth runs too; queue it if that bites.
    const [oldest] = counted
      .filter(([id, running]) => id !== spare && !isBusy(running.session))
      .toSorted(([, a], [, b]) => a.lastActive - b.lastActive);
    if (oldest !== undefined) void this.release(oldest[0]);
  }
}
