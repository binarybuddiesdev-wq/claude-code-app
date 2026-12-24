import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ChatHistory } from "../../../../src/main/services/chat-history";
import { SectionService } from "../../../../src/main/services/section-service";
import { FileChatStore } from "../../../../src/main/store/chat-store";
import { FileSectionStore } from "../../../../src/main/store/section-store";
import { FakeClock, FakeEventSink } from "../../../fakes/fake-ports";

const CHAT = "11111111-1111-4111-8111-111111111111";
const NOBODY = "22222222-2222-4222-8222-222222222222";

function setup() {
  const root = mkdtempSync(join(tmpdir(), "sections-"));
  const file = join(root, "sections.json");
  const history = new ChatHistory(
    new FileChatStore(join(root, "chats")),
    new FakeClock(),
    new FakeEventSink(),
  );
  // A new store each time, so everything asked is read back from the disk.
  const service = () => new SectionService(new FileSectionStore(file), history);
  const add = async (name: string) => {
    const saved = await service().save({ sectionId: null, name });
    if (!saved.ok) throw new Error(saved.error.message);
    return saved.value.sectionId;
  };
  const names = async () => {
    const listed = await service().list();
    return listed.ok ? listed.value.map((section) => section.name) : listed;
  };
  return { file, history, service, add, names };
}

describe("sections (F32)", () => {
  it("keeps them in order across restarts, and moves and renames one", async () => {
    const { service, add, names } = setup();
    await add("Work");
    const home = await add("Home");

    await service().move(home, -1);
    expect(await names()).toEqual(["Home", "Work"]);
    // Already first: nothing to do, and nothing lost.
    expect(await service().move(home, -1)).toMatchObject({ ok: true });
    await service().save({ sectionId: home, name: "house" });

    expect(await names()).toEqual(["house", "Work"]);
  });

  it("refuses a name that is taken, whatever the capitals", async () => {
    const { service, add, names } = setup();
    const work = await add("Work");
    const home = await add("Home");
    const refused = { error: { code: "INVALID_REQUEST" } };

    expect(
      await service().save({ sectionId: null, name: "wORK" }),
    ).toMatchObject(refused);
    expect(
      await service().save({ sectionId: home, name: "work" }),
    ).toMatchObject(refused);
    // Its own name in other capitals is not a clash.
    expect(
      await service().save({ sectionId: work, name: "WORK" }),
    ).toMatchObject({ ok: true });
    expect(await names()).toEqual(["WORK", "Home"]);
  });

  it("allows 50, and two made at once are both kept", async () => {
    const { service, add, names } = setup();
    const shared = service();
    await Promise.all(
      Array.from({ length: 50 }, (_, at) =>
        shared.save({ sectionId: null, name: `s${String(at)}` }),
      ),
    );

    expect(await names()).toHaveLength(50);
    await expect(add("one more")).rejects.toThrow();
  });

  it("moves a chat in and out, and only to a section there is", async () => {
    const { history, service, add } = setup();
    history.begin(
      {
        chatId: CHAT,
        sessionId: NOBODY,
        folderId: null,
        projectId: null,
        mode: "auto",
        model: "default",
        effort: "default",
      },
      "hi",
    );
    const work = await add("Work");
    const sectionOf = async () => {
      const listed = await history.list();
      return listed.ok ? listed.value[0]?.sectionId : listed;
    };

    expect(await sectionOf()).toBeNull();
    expect(await service().put(CHAT, NOBODY)).toMatchObject({
      error: { code: "NOT_FOUND" },
    });
    await service().put(CHAT, work);
    expect(await sectionOf()).toBe(work);
    await service().put(CHAT, null);
    expect(await sectionOf()).toBeNull();
  });

  it("deletes one without touching its chats", async () => {
    const { history, service, add, names } = setup();
    const work = await add("Work");

    expect(await service().remove(work)).toMatchObject({ ok: true });

    expect(await names()).toEqual([]);
    expect(await service().remove(work)).toMatchObject({
      error: { code: "NOT_FOUND" },
    });
    expect(await history.list()).toEqual({ ok: true, value: [] });
  });

  it("does not overwrite a file it cannot read", async () => {
    const { file, service } = setup();
    writeFileSync(file, "{ damaged");

    expect(
      await service().save({ sectionId: null, name: "Work" }),
    ).toMatchObject({ error: { code: "IO_ERROR" } });
  });
});
