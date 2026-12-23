import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createDataFiles } from "../../../../src/main/platform/data-files";

let root = "";
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "data-"));
});
afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});
const files = createDataFiles();

describe("export files and sizes (F30)", () => {
  it("writes a new file and never over an old one", async () => {
    expect((await files.save(root, "a.json", "first")).ok).toBe(true);
    expect((await files.save(root, "a.json", "second")).ok).toBe(false);
    expect(await readFile(join(root, "a.json"), "utf8")).toBe("first");
  });

  it("adds up every file below a folder", async () => {
    await mkdir(join(root, "one", "two"), { recursive: true });
    await writeFile(join(root, "one", "a"), "12345");
    await writeFile(join(root, "one", "two", "b"), "123");

    expect(await files.size(root)).toEqual({ ok: true, value: 8 });
    expect(await files.size(join(root, "none"))).toEqual({
      ok: true,
      value: 0,
    });
  });
});
