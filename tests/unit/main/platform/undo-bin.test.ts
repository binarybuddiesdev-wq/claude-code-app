import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { createUndoBin } from "../../../../src/main/platform/undo-bin";
import { FakeClock } from "../../../fakes/fake-ports";

const set = (isFull = false) => {
  const root = mkdtempSync(join(tmpdir(), "undo-"));
  const folder = join(root, "project");
  const bin = join(root, "bin");
  mkdirSync(join(folder, "src"), { recursive: true });
  mkdirSync(bin);
  const file = join(folder, "src", "a.ts");
  writeFileSync(file, "mine");
  const trash = (path: string) => {
    if (!isFull) renameSync(path, join(bin, "trashed"));
    return Promise.resolve(!isFull);
  };
  const staging = join(root, "staging");
  return {
    undo: createUndoBin(staging, trash, new FakeClock()),
    folder,
    file,
    bin,
    staging,
    root,
  };
};

describe("copies before an undo (F49, S51)", () => {
  it("puts copies in the Recycle Bin and leaves the files", async () => {
    const { undo, folder, file, bin } = set();

    expect(await undo.keepCopy(folder, [file])).toBe(true);

    expect(readFileSync(file, "utf8")).toBe("mine");
    expect(readFileSync(join(bin, "trashed", "src", "a.ts"), "utf8")).toBe(
      "mine",
    );
  });

  it.each([
    ["the Recycle Bin refuses", true, "src/a.ts"],
    ["a file is missing", false, "none.ts"],
    ["a file is outside", false, "../x.ts"],
  ])("says no when %s, and leaves nothing behind", async (_, isFull, name) => {
    const { undo, folder, file, staging, root } = set(isFull);
    writeFileSync(join(root, "x.ts"), "other");

    expect(await undo.keepCopy(folder, [join(folder, name)])).toBe(false);

    expect(readFileSync(file, "utf8")).toBe("mine");
    expect(existsSync(staging) ? readdirSync(staging) : []).toEqual([]);
  });

  it("has nothing to do for no files", async () => {
    const { undo, folder, staging } = set();

    expect(await undo.keepCopy(folder, [])).toBe(true);

    expect(existsSync(staging)).toBe(false);
  });
});
