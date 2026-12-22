import {
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createTextFiles } from "../../../../src/main/platform/text-files";

let root: string;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "text-"));
});
afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

const read = (path: string) => createTextFiles().read(path);
const file = (name: string, content: string | Buffer) => {
  const path = join(root, name);
  writeFileSync(path, content);
  return path;
};

describe("text files for the approval card (S25)", () => {
  it("reads a file, and says null for one that does not exist yet", async () => {
    expect(await read(file("a.txt", "one\n"))).toEqual({
      ok: true,
      value: "one\n",
    });
    expect(await read(join(root, "new.txt"))).toEqual({
      ok: true,
      value: null,
    });
  });

  it.each([
    ["Claude's credentials", () => file(".credentials.json", "{}")],
    ["them in capitals", () => file(".CREDENTIALS.JSON", "{}")],
    ["a binary file", () => file("a.bin", Buffer.from([1, 0, 2]))],
    ["a very large file", () => file("big.txt", "a".repeat(200_001))],
    ["a relative path", () => "a.txt"],
    ["a network path", () => "\\\\server\\share\\a.txt"],
    ["a device path", () => "//./pipe/a"],
    [
      "a directory",
      () => {
        mkdirSync(join(root, "dir"));
        return join(root, "dir");
      },
    ],
    [
      "a link",
      () => {
        mkdirSync(join(root, "to"));
        symlinkSync(join(root, "to"), join(root, "link"), "junction");
        return join(root, "link");
      },
    ],
  ])("refuses %s", async (_name, path) => {
    expect((await read(path())).ok).toBe(false);
  });
});
