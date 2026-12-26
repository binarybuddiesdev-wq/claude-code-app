import type { ChatEvent } from "../../shared/chat";
import { ok, type Result } from "../../shared/errors";
import type { ChatFlag, ChatSummary } from "../../shared/ipc";
import type { ChatRecord, ChatStore, Clock, EventSink } from "../ports";

/** F8: the first 50 characters of the first message, on one line. */
const titleOf = (text: string) =>
  text.trim().replaceAll(/\s+/g, " ").slice(0, 50);

const summaries = (
  found: Result<readonly ChatRecord[]>,
): Result<readonly ChatSummary[]> =>
  found.ok
    ? ok(
        found.value.map((chat) => ({
          projectId: chat.projectId,
          sectionId: chat.sectionId,
          chatId: chat.chatId,
          title: chat.title,
          updatedAt: chat.updatedAt,
          createdAt: chat.createdAt,
          isPinned: chat.isPinned,
          isArchived: chat.isArchived,
          isUnread: chat.isUnread,
          isScheduled: chat.isScheduled,
          ...(chat.importedFrom === null ? {} : { isImported: true }),
        })),
      )
    : found;

/** Ends what the app was in the middle of when it stopped. */
function closed(events: readonly ChatEvent[]): readonly ChatEvent[] {
  const open = new Map<string, ChatEvent>();
  for (const event of events) {
    if (event.kind === "tool_call") {
      open.set(event.toolUseId, {
        kind: "tool_result",
        toolUseId: event.toolUseId,
        content: "Interrupted",
        isError: true,
        denied: false,
      });
    } else if (event.kind === "approval_request") {
      open.set(event.requestId, {
        kind: "approval_answer",
        requestId: event.requestId,
        decision: "deny",
      });
    } else if (event.kind === "tool_result") {
      open.delete(event.toolUseId);
    } else if (event.kind === "approval_answer") {
      open.delete(event.requestId);
    }
  }
  return [...events, ...open.values()];
}

/** What is saved of the chats, and reading it back (F8). */
export class ChatHistory {
  /** Counts what was recorded, so a read can tell it is complete. */
  private recorded = 0;

  constructor(
    private readonly store: ChatStore,
    private readonly clock: Clock,
    private readonly sink: EventSink,
  ) {}

  begin(
    chat: Omit<
      ChatRecord,
      | "title"
      | "createdAt"
      | "updatedAt"
      | "sessionLost"
      | "isScheduled"
      | "sectionId"
      | "importedFrom"
      | "copyOf"
      | "wantedFolder"
      | ChatFlag
    >,
    firstMessage: string,
  ): void {
    const now = this.clock.now().toISOString();
    this.check(
      chat.chatId,
      this.store.create({
        ...chat,
        title: titleOf(firstMessage),
        createdAt: now,
        updatedAt: now,
        sessionLost: false,
        isPinned: false,
        isArchived: false,
        isUnread: false,
        isScheduled: false,
        sectionId: null,
        importedFrom: null,
        copyOf: null,
        wantedFolder: null,
      }),
    );
  }

  /** Says when a message was written, for the window and the file alike. */
  stamp(event: ChatEvent): ChatEvent {
    return event.kind === "user_message" || event.kind === "assistant_text"
      ? { ...event, at: this.clock.now().toISOString() }
      : event;
  }

  record(chatId: string, event: ChatEvent): void {
    this.recorded += 1;
    this.check(chatId, this.store.append(chatId, event));
    if (event.kind === "user_message" || event.kind === "turn_end") {
      this.change(chatId, {
        updatedAt: this.clock.now().toISOString(),
        // Writing in an archived chat brings it back (F15).
        ...(event.kind === "user_message" ? { isArchived: false } : {}),
      });
    } else if (event.kind === "mode_changed") {
      this.change(chatId, { mode: event.mode });
    } else if (event.kind === "notice" && event.code === "SESSION_LOST") {
      this.change(chatId, { sessionLost: true });
    }
  }

  get(chatId: string): Promise<Result<ChatRecord>> {
    return this.store.get(chatId);
  }

  /** A newer copy of a terminal session takes the place of the old one (F34). */
  async replace(
    chatId: string,
    events: readonly ChatEvent[],
    copyOf: NonNullable<ChatRecord["copyOf"]>,
  ): Promise<Result<void>> {
    const replaced = await this.store.replace(chatId, events);
    return replaced.ok ? this.store.update(chatId, { copyOf }) : replaced;
  }

  /** The folder chosen for an imported chat; it was checked to be trusted. */
  setFolder(chatId: string, folderId: string): Promise<Result<void>> {
    return this.store.update(chatId, { folderId, wantedFolder: null });
  }

  change(chatId: string, part: Partial<Omit<ChatRecord, "chatId">>): void {
    this.check(chatId, this.store.update(chatId, part));
  }

  async list(): Promise<Result<readonly ChatSummary[]>> {
    return summaries(await this.store.list());
  }

  async search(query: string): Promise<Result<readonly ChatSummary[]>> {
    return summaries(await this.store.search(query));
  }

  rename(chatId: string, title: string): Promise<Result<void>> {
    return this.store.update(chatId, { title });
  }

  setProject(chatId: string, projectId: string | null): Promise<Result<void>> {
    return this.store.update(chatId, { projectId });
  }

  setSection(chatId: string, sectionId: string | null): Promise<Result<void>> {
    return this.store.update(chatId, { sectionId });
  }

  setFlag(
    chatId: string,
    flag: ChatFlag,
    value: boolean,
  ): Promise<Result<void>> {
    return this.store.update(chatId, { [flag]: value });
  }

  /** Archives, never deletes, what has been quiet for `days` days (F15). */
  async archiveInactive(
    days: number,
    isBusy: (chatId: string) => boolean,
  ): Promise<void> {
    const found = await this.store.list();
    if (!found.ok) return;
    const oldest = new Date(
      this.clock.now().getTime() - days * 86_400_000,
    ).toISOString();
    for (const { chatId, updatedAt, isPinned, isArchived } of found.value) {
      if (isPinned || isArchived || updatedAt >= oldest || isBusy(chatId)) {
        continue;
      }
      const saving = this.store.update(chatId, { isArchived: true });
      this.check(chatId, saving);
      await saving;
    }
  }

  remove(chatId: string): Promise<Result<void>> {
    return this.store.remove(chatId);
  }

  /** The record and all its events, including any that arrive while reading. */
  async load(
    chatId: string,
  ): Promise<Result<{ record: ChatRecord; events: readonly ChatEvent[] }>> {
    const record = await this.store.get(chatId);
    if (!record.ok) return record;
    // Last, so nothing can arrive between the events read and the answer.
    let seen: number;
    let events: Result<readonly ChatEvent[]>;
    do {
      seen = this.recorded;
      events = await this.store.events(chatId);
    } while (seen !== this.recorded);
    return events.ok
      ? ok({ record: record.value, events: events.value })
      : events;
  }

  closed(events: readonly ChatEvent[]): readonly ChatEvent[] {
    return closed(events);
  }

  private check(chatId: string, saving: Promise<Result<void>>): void {
    void saving.then((saved) => {
      if (saved.ok) return;
      this.sink.emit(chatId, {
        kind: "notice",
        text: "This chat could not be saved",
        code: saved.error.code,
      });
    });
  }
}
