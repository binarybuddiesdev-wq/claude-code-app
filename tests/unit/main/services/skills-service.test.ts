import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { SkillsService } from "../../../../src/main/services/skills-service";
import { FileSkillsStore } from "../../../../src/main/store/skills-store";
import { err } from "../../../../src/shared/errors";
import { FakeLogger } from "../../../fakes/fake-logger";
import { FakeDialogs } from "../../../fakes/fake-ports";
import { scriptedSkills } from "../../../fakes/scripted-skills";

const DOCS = "document-skills@anthropic-agent-skills";
const HOUR = 60 * 60 * 1000;

let folder = "";
beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), "skills-"));
});
afterEach(async () => {
  await rm(folder, { recursive: true, force: true });
});

function setup(hasGit = true) {
  const source = scriptedSkills();
  const dialogs = new FakeDialogs();
  const store = new FileSkillsStore(join(folder, "skills.json"));
  let time = Date.parse("2026-12-26T10:00:00.000Z");
  let changes = 0;
  const service = new SkillsService({
    source,
    store,
    dialogs,
    logger: new FakeLogger(),
    clock: { now: () => new Date(time) },
    hasGit: () => Promise.resolve(hasGit),
    onChanged: () => {
      changes += 1;
      return Promise.resolve();
    },
  });
  return {
    service,
    source,
    store,
    dialogs,
    changes: () => changes,
    pass: (hours: number) => {
      time += hours * HOUR;
    },
  };
}

const extra = (name: string, isPlain = true, isInstalled = false) => ({
  id: `${name}@anthropic-agent-skills`,
  name,
  description: name,
  isInstalled,
  isPlain,
});

describe("setting up (F40, S48)", () => {
  it("asks Claude Code nothing before the user agrees", async () => {
    const { service, source } = setup();

    await service.status();
    await service.update();

    expect(source.calls).toEqual([]);
  });

  it("downloads, says what is in it, and installs on a yes", async () => {
    const { service, source, dialogs, changes } = setup();

    const status = await service.setUp();

    expect(source.calls).toEqual(["add", `install ${DOCS}`]);
    expect(dialogs.asked[0]).toContain("document-skills: Word");
    expect(status).toMatchObject({
      ok: true,
      value: { choice: "on", groups: [{ isInstalled: true, isNew: false }] },
    });
    expect(changes()).toBe(1);
  });

  it("installs nothing on Cancel, and does not offer again", async () => {
    const { service, source, dialogs } = setup();
    dialogs.isConfirmed = false;

    const status = await service.setUp();

    expect(source.calls).toEqual(["add"]);
    expect(status).toMatchObject({ value: { choice: "declined" } });
  });

  it("asks nothing after Not now during the download", async () => {
    const { service, source, dialogs } = setup();
    const add = source.add.bind(source);
    source.add = async () => {
      await service.decline();
      return add();
    };

    await service.setUp();

    expect(dialogs.asked).toEqual([]);
    expect(source.calls).toEqual(["add"]);
  });

  it("downloads nothing without Git", async () => {
    const { service, source } = setup(false);

    const status = await service.setUp();

    expect(status).toMatchObject({ error: { code: "GIT_MISSING" } });
    expect(source.calls).toEqual([]);
  });

  it("keeps the choice when an install fails, and shows what is missing", async () => {
    const { service, source, store } = setup();
    source.install = () => Promise.resolve(err("CHANGE_FAILED", "no"));

    await service.setUp();

    expect((await store.get()).choice).toBe("on");
    expect(await service.status()).toMatchObject({
      value: { groups: [{ isInstalled: false, isNew: false }] },
    });
  });

  it("does not offer a group again after Cancel", async () => {
    const { service, source, dialogs } = setup();
    await service.setUp();
    source.groups = [...source.groups, extra("art")];
    dialogs.isConfirmed = false;

    await service.add("art@anthropic-agent-skills");

    expect(await service.status(true)).toMatchObject({
      value: { groups: [{ isNew: false }, { name: "art", isNew: false }] },
    });
  });

  it("says when a group is more than skills", async () => {
    const { service, source, dialogs } = setup();
    await service.setUp();
    source.groups = [...source.groups, extra("runs", false)];

    await service.add("runs@anthropic-agent-skills");

    expect(dialogs.asked.at(-1)).toContain("run by themselves");
  });

  it("still answers when the source cannot be read", async () => {
    const { service, source } = setup();
    await service.setUp();
    source.read = () => Promise.resolve(err("CHANGE_FAILED", "no"));

    expect(await service.status(true)).toMatchObject({
      value: { choice: "on", isUnreadable: true },
    });
  });

  it("installs only a group the source lists, after a yes", async () => {
    const { service, source, dialogs } = setup();
    await service.setUp();
    source.groups = [...source.groups, extra("art")];

    expect(await service.status(true)).toMatchObject({
      value: { groups: [{ isNew: false }, { name: "art", isNew: true }] },
    });
    expect(await service.add("other@elsewhere")).toMatchObject({
      error: { code: "NOT_FOUND" },
    });
    dialogs.isConfirmed = false;
    await service.add("art@anthropic-agent-skills");
    expect(source.calls).not.toContain("install art@anthropic-agent-skills");
    dialogs.isConfirmed = true;
    await service.add("art@anthropic-agent-skills");
    expect(source.calls).toContain("install art@anthropic-agent-skills");
  });
});

describe("the daily update (F40)", () => {
  async function on() {
    const context = setup();
    await context.service.setUp();
    context.source.calls.length = 0;
    context.pass(25);
    return context;
  }

  it("updates what is installed, at most once a day", async () => {
    const { service, source, changes, pass } = await on();

    await service.update();
    pass(1);
    await service.update();

    expect(source.calls).toEqual(["refresh", `update ${DOCS}`]);
    expect(changes()).toBe(2);
  });

  it("installs nothing new and leaves a group that runs code", async () => {
    const { service, source } = await on();
    source.groups = [
      ...source.groups,
      extra("new-group"),
      extra("runs-code", false, true),
    ];

    await service.update();

    expect(source.calls).toEqual(["refresh", `update ${DOCS}`]);
  });

  it("waits a day after a failure too", async () => {
    const { service, source, pass } = await on();
    source.refresh = () => {
      source.calls.push("refresh");
      return Promise.resolve(err("CHANGE_FAILED", "offline"));
    };

    await service.update();
    pass(1);
    await service.update();
    pass(24);
    await service.update();

    expect(source.calls).toEqual(["refresh", "refresh"]);
  });

  it("keeps the date when there was nothing it may update", async () => {
    const { service, source, store } = await on();
    const before = (await store.get()).updatedAt;
    source.groups = source.groups.map((each) => ({ ...each, isPlain: false }));

    await service.update();

    expect((await store.get()).updatedAt).toBe(before);
  });

  it("stops between two groups when the user says so", async () => {
    const { service, source } = await on();
    source.groups = [...source.groups, extra("art", true, true)];
    const update = source.update.bind(source);
    source.update = async (id) => {
      await service.decline();
      return update(id);
    };

    await service.update();

    expect(source.calls).toEqual(["refresh", `update ${DOCS}`]);
  });

  it("stops when the user says so", async () => {
    const { service, source } = await on();
    await service.decline();

    await service.update();

    expect(source.calls).toEqual([]);
  });

  it("fetches nothing when the kept choice cannot be read", async () => {
    const { service, source } = setup();
    await writeFile(join(folder, "skills.json"), "{ not json");

    await service.update();

    expect(source.calls).toEqual([]);
  });
});
