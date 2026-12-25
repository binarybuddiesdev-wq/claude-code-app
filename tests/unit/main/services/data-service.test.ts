import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createDataFiles } from "../../../../src/main/platform/data-files";
import { DataService } from "../../../../src/main/services/data-service";
import { FileChatStore } from "../../../../src/main/store/chat-store";
import { FileSectionStore } from "../../../../src/main/store/section-store";
import { FileProjectStore } from "../../../../src/main/store/project-store";

let root = "";
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "export-"));
});
afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

const service = (picked: string | null) =>
  new DataService({
    chats: new FileChatStore(join(root, "chats")),
    projects: new FileProjectStore(join(root, "projects.json"), {
      now: () => new Date(),
    }),
    sections: new FileSectionStore(join(root, "sections.json")),
    dialogs: {
      pickFiles: () => Promise.resolve([]),
      pickFolder: () => Promise.resolve(picked),
      pickSaveTarget: () => Promise.resolve(null),
      confirm: () => Promise.resolve(false),
    },
    files: createDataFiles(),
    clock: { now: () => new Date("2026-12-24T01:02:03.000Z") },
    folder: join(root, "chats"),
  });

describe("exporting data (F30)", () => {
  it("writes nothing when no folder is chosen", async () => {
    expect(await service(null).export()).toEqual({
      ok: true,
      value: { isSaved: false },
    });
  });

  it("writes one dated JSON file", async () => {
    expect(await service(root).export()).toEqual({
      ok: true,
      value: { isSaved: true },
    });
    const name = (await readdir(root)).find((f) => f.includes("export")) ?? "";
    expect(name).toBe("claude-code-app-export-2026-12-24T01-02-03.000Z.json");
    expect(JSON.parse(await readFile(join(root, name), "utf8"))).toMatchObject({
      chats: [],
      projects: [],
      sections: [],
    });
  });
});
