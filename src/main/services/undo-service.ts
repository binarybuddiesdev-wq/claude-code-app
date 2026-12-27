import { relative, resolve } from "node:path";
import type { ChatEvent } from "../../shared/chat";
import { err, ok, type Result } from "../../shared/errors";
import type { Bin, TextFiles, Timers } from "../ports";

/** A saved chat that is not answering, held so that nothing is sent meanwhile. */
export interface IdleChat {
  readonly cwd: string;
  readonly events: readonly ChatEvent[];
  rewind(
    checkpoint: string,
    isDryRun: boolean,
  ): Promise<Result<readonly string[]>>;
  /** Ends the chat's process: it did not answer in time. */
  abandon(): void;
  /** Says, to the window and the file, that this was undone. */
  undone(checkpoint: string): void;
}

export interface IdleChats {
  whileIdle<T>(
    chatId: string,
    work: (chat: IdleChat) => Promise<Result<T>>,
  ): Promise<Result<T>>;
}

interface Plan {
  /** Every file the rewind may change, and whether there is one there now. */
  readonly files: readonly {
    readonly path: string;
    readonly isThere: boolean;
  }[];
  /** Those changed since Claude left them, or not to be touched. */
  readonly blocked: readonly string[];
}

const REWIND_MS = 60_000;
const FAILED = "Undo did not finish";

const key = (cwd: string, path: string) => resolve(cwd, path).toLowerCase();

/** Where each message stands, and which of them an Undo has already taken back. */
function turnsOf(events: readonly ChatEvent[]) {
  const places = new Map<string, number>();
  const undone: { from: number; until: number }[] = [];
  for (const [at, event] of events.entries()) {
    if (event.kind === "user_message" && event.checkpoint !== undefined) {
      places.set(event.checkpoint, at);
    } else if (event.kind === "files_undone") {
      const from = places.get(event.checkpoint);
      // Only what stood before the Undo: a later message is a new turn.
      if (from !== undefined) undone.push({ from, until: at });
    }
  }
  const isUndone = (place: number) =>
    undone.some(({ from, until }) => place >= from && place < until);
  return { places, isUndone };
}

/** How each file was last left, and since which turn, by the turns still in place. */
function leftBy(cwd: string, events: readonly ChatEvent[]) {
  const { places, isUndone } = turnsOf(events);
  const left = new Map<
    string,
    { path: string; sha256: string | null; turn: number }
  >();
  for (const event of events) {
    if (event.kind !== "files_left") continue;
    const turn = places.get(event.checkpoint);
    if (turn === undefined || isUndone(turn)) continue;
    for (const { path, sha256 } of event.files) {
      const full = resolve(cwd, path);
      left.set(key(cwd, path), { path: full, sha256, turn });
    }
  }
  return { left, places, isUndone };
}

/**
 * Takes the files back to before an answer (F49), only when every one of them is still as
 * Claude left it, and with copies of the current versions in the Recycle Bin first.
 */
export class UndoService {
  constructor(
    private readonly deps: {
      readonly chats: IdleChats;
      readonly files: TextFiles;
      readonly bin: Bin;
      readonly timers: Timers;
    },
  ) {}

  preview(
    chatId: string,
    checkpoint: string,
  ): Promise<Result<{ files: readonly string[]; blocked: readonly string[] }>> {
    return this.deps.chats.whileIdle(chatId, async (chat) => {
      const plan = await this.plan(chat, checkpoint);
      if (!plan.ok) return plan;
      const name = (path: string) => relative(chat.cwd, path);
      return ok({
        files: plan.value.files.map((file) => name(file.path)),
        blocked: plan.value.blocked.map(name),
      });
    });
  }

  run(chatId: string, checkpoint: string): Promise<Result<void>> {
    return this.deps.chats.whileIdle(chatId, async (chat) => {
      // Checked again: the files may have changed since the question was asked.
      const plan = await this.plan(chat, checkpoint);
      if (!plan.ok) return plan;
      if (plan.value.blocked.length > 0) {
        return err("FILES_CHANGED", "A file was changed since Claude left it");
      }
      const current = plan.value.files.filter((file) => file.isThere);
      const paths = current.map((file) => file.path);
      // Copies, so that the files stay put whatever goes wrong from here on.
      if (!(await this.deps.bin.keepCopy(chat.cwd, paths))) {
        return err("IO_ERROR", "No copy could be put in the Recycle Bin");
      }
      const rewound = await this.inTime(chat, checkpoint, false);
      if (!rewound.ok) return err("UNDO_FAILED", FAILED);
      chat.undone(checkpoint);
      return ok(undefined);
    });
  }

  /** A process that never answers is ended, so the chat is not held for good. */
  private inTime(chat: IdleChat, checkpoint: string, isDryRun: boolean) {
    return new Promise<Result<readonly string[]>>((done) => {
      const cancel = this.deps.timers.after(REWIND_MS, () => {
        chat.abandon();
        // Before the rewind itself nothing has been copied or changed.
        done(err(isDryRun ? "IO_ERROR" : "UNDO_FAILED", FAILED));
      });
      void chat.rewind(checkpoint, isDryRun).then((rewound) => {
        cancel();
        done(rewound);
      });
    });
  }

  /** Only for a turn of this chat, named by a checkpoint its history holds (S24). */
  private async plan(
    chat: IdleChat,
    checkpoint: string,
  ): Promise<Result<Plan>> {
    const known = leftBy(chat.cwd, chat.events);
    const from = known.places.get(checkpoint);
    if (from === undefined || known.isUndone(from)) {
      return err("NOT_FOUND", "There is nothing to undo");
    }
    const changing = await this.inTime(chat, checkpoint, true);
    if (!changing.ok) return changing;
    // Also every file recorded since, in case Claude Code leaves one out of its list.
    const candidates = new Map(
      changing.value.map((path) => [key(chat.cwd, path), path]),
    );
    for (const [name, record] of known.left) {
      if (record.turn >= from && !candidates.has(name)) {
        candidates.set(name, record.path);
      }
    }
    const files = [];
    const blocked = [];
    for (const [name, path] of candidates) {
      const now = await this.deps.files.digest(chat.cwd, path);
      const expected = known.left.get(name)?.sha256;
      if (!now.ok || now.value !== expected) blocked.push(path);
      else files.push({ path, isThere: now.value !== null });
    }
    return ok({ files, blocked });
  }
}
