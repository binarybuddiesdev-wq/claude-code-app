import { FakeClock } from "../../../fakes/fake-ports";
import { FileProjectStore } from "../../../../src/main/store/project-store";
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { ChatRecord } from "../../../../src/main/ports";
import { FileChatStore } from "../../../../src/main/store/chat-store";
import type { ChatEvent } from "../../../../src/shared/chat";

let root: string;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "chats-"));
});
afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

const ID = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";
const record = (chatId: string, updatedAt = "2026-01-01T00:00:00.000Z") =>
  ({
    chatId,
    sessionId: OTHER,
    title: "Fix the build",
    folderId: null,
    createdAt: updatedAt,
    updatedAt,
    mode: "auto",
    model: "default",
    effort: "default",
    sessionLost: false,
    isPinned: false,
    isArchived: false,
    isUnread: false,
    sectionId: null,
    importedFrom: null,
    copyOf: null,
    wantedFolder: null,
    isScheduled: false,
    projectId: null,
  }) satisfies ChatRecord;

const said = (text: string): ChatEvent => ({ kind: "user_message", text });
const store = () => new FileChatStore(root);
const valueOf = async <T>(result: Promise<{ ok: boolean; value?: T }>) =>
  (await result).value;

describe("chat history on disk (F8, 02 §6)", () => {
  it("lists saved chats newest first, across restarts", async () => {
    await store().create(record(ID, "2026-01-01T00:00:00.000Z"));
    await store().create(record(OTHER, "2026-02-01T00:00:00.000Z"));

    const listed = await valueOf(store().list());

    expect(listed?.map((chat) => chat.chatId)).toEqual([OTHER, ID]);
  });

  it("changes a record, and reports one it does not have", async () => {
    await store().create(record(ID));

    await store().update(ID, { title: "New name", sessionLost: true });

    expect(await valueOf(store().get(ID))).toMatchObject({
      title: "New name",
      sessionLost: true,
    });
    expect((await store().update(OTHER, {})).ok).toBe(false);
  });

  it("gives back the events in order", async () => {
    const chats = store();
    await chats.create(record(ID));

    void chats.append(ID, said("one"));
    await chats.append(ID, said("two"));

    expect(await valueOf(chats.events(ID))).toEqual([said("one"), said("two")]);
  });

  it("does not keep what only matters while it happens", async () => {
    const chats = store();
    await chats.create(record(ID));

    await chats.append(ID, { kind: "status", status: "idle" });
    await chats.append(ID, {
      kind: "assistant_text_delta",
      messageId: "m",
      text: "a",
    });

    expect(await valueOf(chats.events(ID))).toEqual([]);
  });

  it("drops a line cut by a crash, and keeps what is added after it", async () => {
    const chats = store();
    await chats.create(record(ID));
    await chats.append(ID, said("one"));
    appendFileSync(join(root, ID, "events.ndjson"), '\n{"kind":"user_mes');

    await chats.append(ID, said("two"));

    expect(await valueOf(chats.events(ID))).toEqual([said("one"), said("two")]);
  });

  it("deletes the folder and the entry (S40)", async () => {
    const chats = store();
    await chats.create(record(ID));
    await chats.append(ID, said("secret"));
    mkdirSync(join(root, ID, "attachments"));
    writeFileSync(join(root, ID, "attachments", "a.txt"), "x");

    await chats.remove(ID);

    expect(existsSync(join(root, ID))).toBe(false);
    expect(await valueOf(chats.list())).toEqual([]);
  });

  it.each(["..", "../x", "index.json", OTHER])(
    "removes nothing for an id it does not have, %s",
    async (chatId) => {
      const chats = store();
      await chats.create(record(ID));

      expect((await chats.remove(chatId)).ok).toBe(false);
      expect((await chats.append(chatId, said("a"))).ok).toBe(false);
      expect(existsSync(join(root, "index.json"))).toBe(true);
      expect(await valueOf(chats.list())).toHaveLength(1);
    },
  );

  it("leaves an unreadable index alone rather than overwrite it", async () => {
    writeFileSync(join(root, "index.json"), "{");

    expect((await store().create(record(ID))).ok).toBe(false);
    expect((await store().list()).ok).toBe(false);
  });

  it("searches titles and message text, ignoring case", async () => {
    const chats = store();
    await chats.create(record(ID));
    await chats.create({ ...record(OTHER), title: "Other" });
    await chats.append(OTHER, {
      kind: "assistant_text",
      messageId: "m",
      text: "The Parser failed",
    });
    const found = async (query: string) =>
      (await valueOf(chats.search(query)))?.map((chat) => chat.chatId);

    expect(await found("BUILD")).toEqual([ID]);
    expect(await found("parser")).toEqual([OTHER]);
    expect(await found("nothing")).toEqual([]);
  });
});

describe("pinned and archived (F15)", () => {
  it("reads a chat saved before these existed as neither", async () => {
    const root = mkdtempSync(join(tmpdir(), "old-"));
    writeFileSync(
      join(root, "index.json"),
      JSON.stringify([
        {
          chatId: "11111111-1111-4111-8111-111111111111",
          sessionId: "22222222-2222-4222-8222-222222222222",
          title: "old",
          folderId: null,
          createdAt: "2026-01-01T00:00:00Z",
          updatedAt: "2026-01-01T00:00:00Z",
          mode: "auto",
          model: "default",
          effort: "default",
          sessionLost: false,
        },
      ]),
    );

    expect(await new FileChatStore(root).list()).toMatchObject({
      value: [{ title: "old", isPinned: false, isArchived: false }],
    });
  });
});

describe("project store (F19)", () => {
  const draft = {
    projectId: null,
    name: "Portal",
    instructions: "Be brief",
    folderId: null,
  };
  const store = () =>
    new FileProjectStore(
      join(mkdtempSync(join(tmpdir(), "projects-")), "projects.json"),
      new FakeClock(),
    );

  it("keeps, changes and removes a project", async () => {
    const projects = store();
    const made = await projects.save(draft);
    if (!made.ok) throw new Error(made.error.code);
    const { projectId } = made.value;

    await projects.save({ ...draft, projectId, name: "Gateway" });
    expect(await projects.get(projectId)).toMatchObject({
      ok: true,
      value: { name: "Gateway", instructions: "Be brief" },
    });

    await projects.remove(projectId);
    expect(await projects.list()).toEqual({ ok: true, value: [] });
  });

  it("refuses an id it does not have", async () => {
    const projects = store();
    const unknown = "77777777-7777-4777-8777-777777777777";

    expect(await projects.save({ ...draft, projectId: unknown })).toMatchObject(
      { ok: false, error: { code: "NOT_FOUND" } },
    );
    expect(await projects.remove(unknown)).toMatchObject({ ok: false });
  });
});

describe("imported chats on disk (F34)", () => {
  it("writes the events and then the entry", async () => {
    await store().import(record(ID), [said("one")]);

    expect(await valueOf(store().events(ID))).toEqual([said("one")]);
    expect(await valueOf(store().list())).toHaveLength(1);
  });

  it("leaves nothing behind when the entry cannot be written", async () => {
    mkdirSync(join(root, "index.json.tmp"));

    const imported = await store().import(record(ID), [said("one")]);

    expect(imported.ok).toBe(false);
    expect(existsSync(join(root, ID))).toBe(false);
  });

  it("replaces the whole history of a saved chat only", async () => {
    await store().import(record(ID), [said("old")]);

    await store().replace(ID, [said("new")]);

    expect(await valueOf(store().events(ID))).toEqual([said("new")]);
    expect((await store().replace(OTHER, [])).ok).toBe(false);
  });
});
