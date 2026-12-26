import {
  mkdir,
  mkdtemp,
  rm,
  symlink,
  utimes,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { madeSince } from "../../../../src/main/attachments/made-files";

let folder: string;
beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), "made-"));
});
afterEach(async () => {
  await rm(folder, { recursive: true, force: true });
});

const write = async (path: string) => {
  await mkdir(join(folder, path, ".."), { recursive: true });
  await writeFile(join(folder, path), "x");
};
const names = async (since: number) =>
  (await madeSince(folder, new Date(since))).map((path) => basename(path));

describe("documents made in a chat's folder (F41)", () => {
  it("finds documents written since the message, in folders too", async () => {
    const since = Date.now();
    await write("deck.pptx");
    await write(join("out", "sheet.XLSX"));
    await write("notes.txt");

    expect((await names(since)).sort()).toEqual(["deck.pptx", "sheet.XLSX"]);
  });

  it("leaves out files that were there before", async () => {
    await write("old.pdf");

    expect(await names(Date.now() + 60_000)).toEqual([]);
  });

  it("does not look into dot folders, packages or Office's lock files", async () => {
    const since = Date.now();
    await write(join(".cache", "a.pdf"));
    await write(join("node_modules", "b.pdf"));
    await write("~$deck.pptx");

    expect(await names(since)).toEqual([]);
  });

  it("does not follow a link out of the folder (S49)", async () => {
    const outside = await mkdtemp(join(tmpdir(), "outside-"));
    await writeFile(join(outside, "secret.pdf"), "x");
    // A junction needs no rights on Windows.
    await symlink(outside, join(folder, "linked"), "junction");

    expect(await names(Date.now() - 60_000)).toEqual([]);
    await rm(outside, { recursive: true, force: true });
  });

  it("gives at most ten, the newest first", async () => {
    for (let at = 0; at < 12; at += 1) {
      await write(`${String(at)}.pdf`);
      const when = new Date(Date.now() + at * 1000);
      await utimes(join(folder, `${String(at)}.pdf`), when, when);
    }

    const found = await names(Date.now() - 60_000);

    expect(found).toHaveLength(10);
    expect(found[0]).toBe("11.pdf");
  });

  it("gives nothing for a folder that is gone", async () => {
    expect(await madeSince(join(folder, "none"), new Date(0))).toEqual([]);
  });
});
