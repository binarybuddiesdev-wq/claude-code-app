import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ChatHistory } from "../../../../src/main/services/chat-history";
import { FileChatStore } from "../../../../src/main/store/chat-store";
import { FakeEventSink } from "../../../fakes/fake-ports";

const id = (last: number) =>
  `0f8fad5b-d9cb-469f-a165-70867728950${String(last)}`;

describe("archiving quiet chats (F15)", () => {
  it("archives only what is old, not pinned and not busy", async () => {
    const store = new FileChatStore(mkdtempSync(join(tmpdir(), "archive-")));
    const add = (last: number, updatedAt: string, isPinned = false) =>
      store.create({
        chatId: id(last),
        title: String(last),
        folderId: id(9),
        createdAt: updatedAt,
        updatedAt,
        isPinned,
        isArchived: false,
        isUnread: false,
        sectionId: null,
        importedFrom: null,
        copyOf: null,
        wantedFolder: null,
        isScheduled: false,
        sessionLost: false,
        projectId: null,
        sessionId: id(8),
        mode: "auto",
        model: "default",
        effort: "default",
      });
    await add(1, "2026-01-01T00:00:00.000Z");
    await add(2, "2026-01-30T00:00:00.000Z");
    await add(3, "2026-01-01T00:00:00.000Z", true);
    await add(4, "2026-01-01T00:00:00.000Z");
    const history = new ChatHistory(
      store,
      { now: () => new Date("2026-02-01T00:00:00.000Z") },
      new FakeEventSink(),
    );

    await history.archiveInactive(7, (chatId) => chatId === id(4));

    const listed = await store.list();
    const archived = listed.ok
      ? listed.value.filter((chat) => chat.isArchived).map((chat) => chat.title)
      : [];
    expect(archived).toEqual(["1"]);
  });
});
