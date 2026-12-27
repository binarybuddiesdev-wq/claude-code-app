import {
  appendFile,
  mkdir,
  readFile,
  rename,
  rm,
  writeFile,
} from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import {
  ChatEventSchema,
  EffortChoiceSchema,
  ModelChoiceSchema,
  PermissionModeSchema,
  type ChatEvent,
} from "../../shared/chat";
import { err, ok, type Result } from "../../shared/errors";
import type { ChatRecord, ChatStore } from "../ports";
import { createQueue } from "./in-turn";
import { readJson, writeJson } from "./json-file";

// The id names a folder that can be removed, so only a UUID is ever accepted.
const RecordSchema = z.object({
  chatId: z.uuid(),
  sessionId: z.uuid(),
  title: z.string(),
  folderId: z.uuid().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
  mode: PermissionModeSchema,
  model: ModelChoiceSchema,
  effort: EffortChoiceSchema,
  sessionLost: z.boolean(),
  /** Claude Code has the session, though no reply may show it. */
  isHeld: z.boolean().optional(),
  // Absent from chats saved before F15.
  isPinned: z.boolean().default(false),
  isArchived: z.boolean().default(false),
  isUnread: z.boolean().default(false),
  isScheduled: z.boolean().default(false),
  projectId: z.uuid().nullable().default(null),
  sectionId: z.uuid().nullable().default(null),
  importedFrom: z.uuid().nullable().default(null),
  copyOf: z
    .object({ sessionId: z.uuid(), size: z.number(), mtimeMs: z.number() })
    .nullable()
    .default(null),
  wantedFolder: z.string().nullable().default(null),
});
const IndexSchema = z.array(RecordSchema);

/** Only needed while they happen (02 §6). */
const NOT_STORED = new Set<ChatEvent["kind"]>([
  "assistant_text_delta",
  "status",
  "mode_changed",
  "meter",
]);

const lines = (events: readonly ChatEvent[]) =>
  events
    .filter((event) => !NOT_STORED.has(event.kind))
    .map((event) => `\n${JSON.stringify(event)}`)
    .join("");

const unknownChat = () => err("NOT_FOUND", "No such chat");
const isMissing = (error: unknown) =>
  error instanceof Error && "code" in error && error.code === "ENOENT";

function parseLine(line: string): ChatEvent[] {
  try {
    const parsed = ChatEventSchema.safeParse(JSON.parse(line));
    return parsed.success ? [parsed.data] : [];
  } catch {
    // A line cut short by a crash is dropped (02 §6).
    return [];
  }
}

export class FileChatStore implements ChatStore {
  private readonly inTurn = createQueue();

  constructor(private readonly root: string) {}

  list(): Promise<Result<readonly ChatRecord[]>> {
    return this.inTurn(() => this.read());
  }

  get(chatId: string): Promise<Result<ChatRecord>> {
    return this.inTurn(() => this.find(chatId));
  }

  create(record: ChatRecord): Promise<Result<void>> {
    return this.inTurn(async () => {
      const parsed = RecordSchema.safeParse(record);
      if (!parsed.success) return err("IO_ERROR", "Not a chat record");
      const chats = await this.read();
      return chats.ok ? this.write([...chats.value, parsed.data]) : chats;
    });
  }

  import(
    record: ChatRecord,
    events: readonly ChatEvent[],
  ): Promise<Result<void>> {
    return this.inTurn(async () => {
      const parsed = RecordSchema.safeParse(record);
      if (!parsed.success) return err("IO_ERROR", "Not a chat record");
      const chats = await this.read();
      if (!chats.ok) return chats;
      const written = await this.writeEvents(parsed.data.chatId, events);
      const saved = written.ok
        ? await this.write([...chats.value, parsed.data])
        : written;
      if (!saved.ok) {
        // Never half a chat; a folder that stays behind is in no list.
        await rm(join(this.root, parsed.data.chatId), {
          recursive: true,
          force: true,
        }).catch(() => undefined);
      }
      return saved;
    });
  }

  replace(chatId: string, events: readonly ChatEvent[]): Promise<Result<void>> {
    return this.inTurn(async () => {
      const found = await this.find(chatId);
      return found.ok ? this.writeEvents(chatId, events) : found;
    });
  }

  update(
    chatId: string,
    part: Partial<Omit<ChatRecord, "chatId">>,
  ): Promise<Result<void>> {
    return this.inTurn(async () => {
      const chats = await this.read();
      if (!chats.ok) return chats;
      if (!chats.value.some((chat) => chat.chatId === chatId)) {
        return unknownChat();
      }
      return this.write(
        chats.value.map((chat) =>
          chat.chatId === chatId ? { ...chat, ...part } : chat,
        ),
      );
    });
  }

  remove(chatId: string): Promise<Result<void>> {
    return this.inTurn(async () => {
      const found = await this.find(chatId);
      if (!found.ok) return found;
      try {
        await rm(join(this.root, found.value.chatId), {
          recursive: true,
          force: true,
        });
      } catch {
        return err("IO_ERROR", "The chat could not be deleted");
      }
      const chats = await this.read();
      return chats.ok
        ? this.write(chats.value.filter((chat) => chat.chatId !== chatId))
        : chats;
    });
  }

  append(chatId: string, event: ChatEvent): Promise<Result<void>> {
    if (NOT_STORED.has(event.kind)) return Promise.resolve(ok(undefined));
    return this.inTurn(async () => {
      const found = await this.find(chatId);
      if (!found.ok) return found;
      try {
        await mkdir(join(this.root, chatId), { recursive: true });
        // The newline goes first, so a cut line never swallows the next one.
        await appendFile(this.eventsPath(chatId), `\n${JSON.stringify(event)}`);
        return ok(undefined);
      } catch {
        return err("IO_ERROR", "The chat could not be saved");
      }
    });
  }

  events(chatId: string): Promise<Result<readonly ChatEvent[]>> {
    return this.inTurn(async () => {
      const found = await this.find(chatId);
      return found.ok ? this.readEvents(chatId) : found;
    });
  }

  /** shortcut: reads every chat; move to SQLite full-text search if it gets slow. */
  search(query: string): Promise<Result<readonly ChatRecord[]>> {
    return this.inTurn(async () => {
      const chats = await this.read();
      if (!chats.ok) return chats;
      const wanted = query.toLowerCase();
      const has = (text: string) => text.toLowerCase().includes(wanted);
      const matches: ChatRecord[] = [];
      for (const chat of chats.value) {
        if (has(chat.title)) {
          matches.push(chat);
          continue;
        }
        const events = await this.readEvents(chat.chatId);
        const isSaid =
          events.ok &&
          events.value.some(
            (event) =>
              (event.kind === "user_message" ||
                event.kind === "assistant_text") &&
              has(event.text),
          );
        if (isSaid) matches.push(chat);
      }
      return ok(matches);
    });
  }

  /** Atomic, as `writeJson` is. */
  private async writeEvents(
    chatId: string,
    events: readonly ChatEvent[],
  ): Promise<Result<void>> {
    try {
      await mkdir(join(this.root, chatId), { recursive: true });
      const temporary = `${this.eventsPath(chatId)}.tmp`;
      await writeFile(temporary, lines(events), { flush: true });
      await rename(temporary, this.eventsPath(chatId));
      return ok(undefined);
    } catch {
      return err("IO_ERROR", "The chat could not be saved");
    }
  }

  private eventsPath(chatId: string): string {
    return join(this.root, chatId, "events.ndjson");
  }

  private async readEvents(
    chatId: string,
  ): Promise<Result<readonly ChatEvent[]>> {
    try {
      const content = await readFile(this.eventsPath(chatId), "utf8");
      return ok(content.split("\n").flatMap(parseLine));
    } catch (error: unknown) {
      return isMissing(error)
        ? ok([])
        : err("IO_ERROR", "The chat could not be read");
    }
  }

  private async find(chatId: string): Promise<Result<ChatRecord>> {
    const chats = await this.read();
    if (!chats.ok) return chats;
    const found = chats.value.find((chat) => chat.chatId === chatId);
    return found === undefined ? unknownChat() : ok(found);
  }

  private async read(): Promise<Result<readonly ChatRecord[]>> {
    const read = await readJson(join(this.root, "index.json"), IndexSchema, []);
    return read.ok
      ? ok(
          read.value.toSorted((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
        )
      : read;
  }

  private write(chats: readonly ChatRecord[]): Promise<Result<void>> {
    return writeJson(join(this.root, "index.json"), chats);
  }
}
