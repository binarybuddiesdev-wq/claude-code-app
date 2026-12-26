import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ImportService } from "../../../../src/main/services/import-service";
import { FileChatStore } from "../../../../src/main/store/chat-store";
import type { ReadSession } from "../../../../src/main/ports";
import {
  FakeFolderStore,
  FakeSettingsStore,
  FakeTerminalSessions,
} from "../../../fakes/fake-ports";

const ID = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";
const session = (title: string, folder = "C:\\work"): ReadSession => ({
  title,
  folder,
  events: [{ kind: "user_message", text: "hi" }],
  firstAt: "2026-12-01T10:00:00.000Z",
  lastAt: "2026-12-02T10:00:00.000Z",
  size: 10,
  mtimeMs: 1_000,
});

function setup() {
  const sessions = new FakeTerminalSessions();
  sessions.found.set(ID, session("First"));
  sessions.found.set(OTHER, session("Second"));
  const chats = new FileChatStore(mkdtempSync(join(tmpdir(), "import-")));
  const folders = new FakeFolderStore();
  const progress: string[] = [];
  const service = new ImportService({
    sessions,
    chats,
    folders,
    settings: new FakeSettingsStore(),
    progress: (done, total) =>
      progress.push(`${String(done)}/${String(total)}`),
  });
  const records = async () => {
    const found = await chats.list();
    return found.ok ? found.value : [];
  };
  return { sessions, chats, folders, service, records, progress };
}

describe("importing terminal sessions (F34, S46)", () => {
  it("reads nothing until the sessions are asked for", () => {
    expect(setup().sessions.reads).toEqual([]);
  });

  it("copies the ticked ones, with their own dates, and not twice", async () => {
    const { service, records, chats, progress } = setup();
    await service.list();

    expect(await service.import([ID])).toEqual({
      ok: true,
      value: { imported: 1, failed: [] },
    });

    const [record] = await records();
    expect(record).toMatchObject({
      title: "First",
      importedFrom: ID,
      copyOf: { sessionId: ID, size: 10, mtimeMs: 1_000 },
      createdAt: "2026-12-01T10:00:00.000Z",
      updatedAt: "2026-12-02T10:00:00.000Z",
    });
    expect(record?.sessionId).not.toBe(ID);
    expect(await chats.events(record?.chatId ?? "")).toMatchObject({
      value: [{ kind: "user_message", text: "hi" }],
    });
    expect(progress).toEqual(["1/1"]);
    expect(await service.list()).toMatchObject({
      value: [{ sessionId: OTHER }],
    });
  });

  it("refuses an id it did not list", async () => {
    const { service, records } = setup();

    expect(await service.import([ID])).toMatchObject({
      error: { code: "NOT_FOUND" },
    });
    expect(await records()).toEqual([]);
  });

  it("uses a folder the user already trusts, and only that", async () => {
    const { service, folders, records, sessions } = setup();
    const known = await folders.upsert("C:\\Work", "Work");
    const folderId = known.ok ? known.value.folderId : "";
    await folders.setTrusted(folderId);
    sessions.found.set(OTHER, session("Second", "C:\\elsewhere"));
    await service.list();

    await service.import([ID, OTHER]);

    const found = await records();
    expect(found.find((each) => each.importedFrom === ID)).toMatchObject({
      folderId,
      wantedFolder: null,
    });
    expect(found.find((each) => each.importedFrom === OTHER)).toMatchObject({
      folderId: null,
      wantedFolder: "C:\\elsewhere",
    });
    expect((await folders.list()).ok).toBe(true);
  });

  it("names each one that could not be copied and keeps the rest", async () => {
    const { service, sessions, records } = setup();
    await service.list();
    sessions.found.delete(ID);

    expect(await service.import([ID, OTHER])).toEqual({
      ok: true,
      value: { imported: 1, failed: [{ title: "First", code: "NOT_FOUND" }] },
    });
    expect(await records()).toHaveLength(1);
  });

  it("runs one at a time, and cancel keeps the finished ones", async () => {
    const { service, records } = setup();
    await service.list();

    const running = service.import([ID, OTHER]);
    const second = await service.import([ID]);
    service.cancel();

    expect(second).toMatchObject({ error: { code: "SESSION_BUSY" } });
    expect(await running).toMatchObject({ value: { imported: 1 } });
    expect(await records()).toHaveLength(1);
  });
});
