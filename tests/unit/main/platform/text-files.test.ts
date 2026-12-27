import { createHash } from "node:crypto";
import {
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync,
  linkSync,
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

const read = (path: string) => createTextFiles().read(root, path);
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
    ["a file outside the folder", () => join(root, "..", "other.txt")],
    ["an alternate data stream", () => `${file("s.txt", "x")}::$DATA`],
    ["a name with a trailing dot", () => `${file(".credentials.json", "{}")}.`],
    [
      "a file under a linked folder",
      () => {
        mkdirSync(join(root, "real"));
        file(join("real", "a.txt"), "x");
        symlinkSync(join(root, "real"), join(root, "via"), "junction");
        return join(root, "via", "a.txt");
      },
    ],
    [
      "a second name of another file",
      () => {
        linkSync(file("one.txt", "x"), join(root, "two.txt"));
        return join(root, "two.txt");
      },
    ],
  ])("refuses %s", async (_name, path) => {
    expect((await read(path())).ok).toBe(false);
  });
});

describe("files suggested after @ (F45)", () => {
  const list = (query: string) => createTextFiles().list(root, query);

  it("finds by any part of the path, names that start with it first", async () => {
    mkdirSync(join(root, "src"));
    file("notes.txt", "");
    file(join("src", "app.ts"), "");
    file(join("src", "old-app.ts"), "");

    expect(await list("app")).toEqual(["src/app.ts", "src/old-app.ts"]);
    expect(await list("SRC/")).toHaveLength(2);
    expect(await list("")).toEqual([
      "notes.txt",
      "src/app.ts",
      "src/old-app.ts",
    ]);
  });

  it("leaves out the credentials, packages, git and what links lead to", async () => {
    const outside = mkdtempSync(join(tmpdir(), "outside-"));
    writeFileSync(join(outside, "far.txt"), "");
    symlinkSync(outside, join(root, "link"), "junction");
    for (const folder of [".git", "node_modules"]) {
      mkdirSync(join(root, folder));
      file(join(folder, "in.txt"), "");
    }
    file(".credentials.json", "{}");
    file(".env.example", "");

    expect(await list("")).toEqual([".env.example"]);
    rmSync(outside, { recursive: true, force: true });
  });

  // After "@", Claude Code reads what it takes for a path, with no permission card.
  it("leaves out names that would be read as a path outside the folder", async () => {
    for (const folder of [
      "~",
      "~user",
      "a\u00a0@~",
      "a @~",
      "b\u3000c",
      "..#x",
    ]) {
      mkdirSync(join(root, folder));
      file(join(folder, "key"), "");
    }
    file("icon@2x.png", "");
    file("my notes.txt", "");

    expect(await list("")).toEqual(["icon@2x.png", "my notes.txt"]);
  });

  it("leaves out a file with a second hard link", async () => {
    linkSync(file("one.txt", ""), join(root, "two.txt"));

    expect(await list("")).toEqual([]);
  });

  it("answers at most twenty, and nothing for a share or a missing folder", async () => {
    for (let count = 0; count < 30; count += 1) file(`f${String(count)}`, "");

    expect(await list("f")).toHaveLength(20);
    const files = createTextFiles();
    expect(await files.list("\\\\server\\share", "")).toEqual([]);
    expect(await files.list(join(root, "none"), "")).toEqual([]);
  });
});

describe("a file to open in the editor (F46)", () => {
  const locate = (path: string) => createTextFiles().locate(root, path);

  it("gives the path of a plain file below the folder, however large", async () => {
    const big = file("big.txt", "a".repeat(200_001));

    expect(await locate(big)).toEqual({
      ok: true,
      value: big,
    });
  });

  it.each([
    ["Claude's credentials", () => file(".credentials.json", "{}")],
    ["a missing file", () => join(root, "gone.txt")],
    ["a file outside", () => join(root, "..", "out.txt")],
    ["a share", () => "\\\\server\\share\\a.txt"],
    ["the folder itself", () => root],
  ])("refuses %s", async (_, path) => {
    expect((await locate(path())).ok).toBe(false);
  });
});

describe("the digest of a file (F49)", () => {
  const digest = (path: string) => createTextFiles().digest(root, path);

  it("is the SHA-256 of its bytes, binary ones too", async () => {
    const path = file("d.bin", "abc\0");

    expect(await digest(path)).toEqual({
      ok: true,
      value: createHash("sha256").update("abc\0").digest("hex"),
    });
  });

  it("is null for a file that is not there", async () => {
    expect(await digest(join(root, "none.txt"))).toEqual({
      ok: true,
      value: null,
    });
  });

  it.each([
    ["outside", () => join(root, "..", "x.txt")],
    ["Claude's credentials", () => file(".credentials.json", "{}")],
  ])("is refused for a file %s", async (_, path) => {
    expect((await digest(path())).ok).toBe(false);
  });
});
