import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { FileFolderStore } from "../../../../src/main/store/folder-store";
import { FakeClock } from "../../../fakes/fake-ports";

let root: string;
let file: string;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "folders-"));
  file = join(root, "data", "folders.json");
});
afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

const store = () => new FileFolderStore(file, new FakeClock());
const value = <T>(result: { ok: boolean; value?: T }): T => {
  if (result.value === undefined) throw new Error("expected a value");
  return result.value;
};

describe("FileFolderStore", () => {
  it("is empty before anything is saved", async () => {
    expect(await store().list()).toEqual({ ok: true, value: [] });
  });

  it("keeps a folder and its trust across instances (S29)", async () => {
    const added = value(await store().upsert("C:\\work", "work"));
    expect(added.trusted).toBe(false);

    await store().setTrusted(added.folderId);

    expect(await store().get(added.folderId)).toMatchObject({
      value: { path: "C:\\work", trusted: true },
    });
    expect(readFileSync(file, "utf8")).toContain("C:\\\\work");
  });

  it("keeps one entry per path whatever its case, and keeps its trust", async () => {
    const folders = store();
    const first = value(await folders.upsert("C:\\Work", "Work"));
    await folders.setTrusted(first.folderId);

    const again = value(await folders.upsert("c:\\work", "work"));

    expect(again).toMatchObject({ folderId: first.folderId, trusted: true });
    expect(value(await folders.list())).toHaveLength(1);
    expect(again.lastUsedAt > first.lastUsedAt).toBe(true);
  });

  it("loses nothing when two writes overlap", async () => {
    const folders = store();

    await Promise.all([
      folders.upsert("C:\\a", "a"),
      folders.upsert("C:\\b", "b"),
    ]);

    expect(value(await folders.list())).toHaveLength(2);
  });

  it("reports NOT_FOUND for an unknown id", async () => {
    expect(await store().get("nope")).toMatchObject({
      error: { code: "NOT_FOUND" },
    });
    expect(await store().setTrusted("nope")).toMatchObject({
      error: { code: "NOT_FOUND" },
    });
  });

  it.each(["{not json", '[{"path":1}]'])(
    "reports IO_ERROR for a damaged file and leaves it alone: %s",
    async (content) => {
      await store().upsert("C:\\a", "a");
      writeFileSync(file, content);

      expect(await store().upsert("C:\\b", "b")).toMatchObject({
        error: { code: "IO_ERROR" },
      });
      expect(readFileSync(file, "utf8")).toBe(content);
    },
  );

  it("reports IO_ERROR when the file cannot be written", async () => {
    writeFileSync(join(root, "data"), "a file where the folder should be");

    expect(await store().upsert("C:\\a", "a")).toMatchObject({
      error: { code: "IO_ERROR" },
    });
  });
});
