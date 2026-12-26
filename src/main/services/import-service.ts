import { resolve } from "node:path";
import { err, ok, type Result } from "../../shared/errors";
import type { ImportableSession, ImportReport } from "../../shared/ipc";
import type {
  ChatStore,
  FolderStore,
  SettingsStore,
  TerminalSessions,
} from "../ports";

export interface ImportDependencies {
  readonly sessions: TerminalSessions;
  readonly chats: ChatStore;
  readonly folders: FolderStore;
  readonly settings: SettingsStore;
  readonly progress: (done: number, total: number) => void;
}

/** Compared as written: a path from a session file is never looked up (S46). */
const samePath = (a: string, b: string) =>
  resolve(a).toLowerCase() === resolve(b).toLowerCase();

/** Copies terminal sessions into the app, one at a time (F34). */
export class ImportService {
  /** Only what was listed can be asked for (S46). */
  private listed = new Map<string, ImportableSession>();
  private isRunning = false;
  private isCancelled = false;

  constructor(private readonly deps: ImportDependencies) {}

  async list(): Promise<Result<readonly ImportableSession[]>> {
    const found = await this.deps.sessions.list();
    if (!found.ok) return found;
    const chats = await this.deps.chats.list();
    if (!chats.ok) return chats;
    const taken = new Set(chats.value.map((chat) => chat.importedFrom));
    const open = found.value.filter((each) => !taken.has(each.sessionId));
    this.listed = new Map(open.map((each) => [each.sessionId, each]));
    return ok(open);
  }

  async import(sessionIds: readonly string[]): Promise<Result<ImportReport>> {
    if (this.isRunning) return err("SESSION_BUSY", "An import is running");
    const wanted = [...new Set(sessionIds)].map((id) => this.listed.get(id));
    if (wanted.includes(undefined)) {
      return err("NOT_FOUND", "That session was not listed");
    }
    this.isRunning = true;
    this.isCancelled = false;
    try {
      let imported = 0;
      const failed: ImportReport["failed"][number][] = [];
      const sessions = wanted.filter((each) => each !== undefined);
      for (const [index, session] of sessions.entries()) {
        if (this.cancelled()) break;
        this.deps.progress(index + 1, sessions.length);
        const copied = await this.copy(session.sessionId);
        if (copied.ok) {
          imported += 1;
          this.listed.delete(session.sessionId);
        } else {
          failed.push({ title: session.title, code: copied.error.code });
        }
      }
      return ok({ imported, failed });
    } finally {
      this.isRunning = false;
    }
  }

  /** Keeps the finished ones; the one being copied finishes. */
  cancel(): void {
    this.isCancelled = true;
  }

  /** A method, because it can turn true during any wait. */
  private cancelled(): boolean {
    return this.isCancelled;
  }

  private async copy(importedFrom: string): Promise<Result<void>> {
    const read = await this.deps.sessions.read(importedFrom);
    if (!read.ok) return read;
    const { title, folder, events, size, mtimeMs, firstAt, lastAt } =
      read.value;
    const known = await this.deps.folders.list();
    if (!known.ok) return known;
    const trusted = known.value.find(
      (each) =>
        each.trusted && each.isRemoved !== true && samePath(each.path, folder),
    );
    const { mode, model, effort } = await this.deps.settings.get();
    const changed = new Date(mtimeMs).toISOString();
    return this.deps.chats.import(
      {
        chatId: crypto.randomUUID(),
        sessionId: crypto.randomUUID(),
        title,
        folderId: trusted?.folderId ?? null,
        createdAt: firstAt ?? changed,
        updatedAt: lastAt ?? changed,
        mode,
        model,
        effort,
        sessionLost: false,
        isPinned: false,
        isArchived: false,
        isUnread: false,
        isScheduled: false,
        projectId: null,
        sectionId: null,
        importedFrom,
        copyOf: { sessionId: importedFrom, size, mtimeMs },
        wantedFolder: trusted === undefined ? folder : null,
      },
      events,
    );
  }
}
