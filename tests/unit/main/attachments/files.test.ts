import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { safeName } from "../../../../src/main/attachments/safe-name";
import { FileAttachments } from "../../../../src/main/attachments/files";

const CHAT = "11111111-1111-4111-8111-111111111111";
const PNG = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 1, 2]);
const MB = 1024 * 1024;

let root: string;
let picked: string;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "att-"));
  picked = join(root, "picked");
  mkdirSync(picked);
});
afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

const chats = () => join(root, "chats");
const attachments = () => new FileAttachments(chats(), () => "data:thumb");
const file = (name: string, content: string | Buffer) => {
  const path = join(picked, name);
  writeFileSync(path, content);
  return { path };
};

describe("safeName (S33)", () => {
  it.each([
    ["..\\..\\x.txt", "x.txt"],
    ["../../y.txt", "y.txt"],
    ["a b(1).png", "a_b_1_.png"],
    ["..", "file"],
    ["", "file"],
    ["CON", "_CON"],
    ["nul.txt", "_nul.txt"],
    ["trailing. . ", "trailing._._"],
    [`${"a".repeat(100)}.log`, `${"a".repeat(76)}.log`],
  ])("turns %j into %j", (name, expected) => {
    expect(safeName(name)).toBe(expected);
  });
});

describe("attachments (F7, S31 to S33)", () => {
  it("tells an image from another file by its first bytes", async () => {
    const store = attachments();

    expect(await store.add(file("a.png", PNG))).toMatchObject({
      value: { kind: "image", name: "a.png", thumbnail: "data:thumb" },
    });
    expect(await store.add(file("a.txt", "hi"))).toMatchObject({
      value: { kind: "file", size: 2 },
    });
  });

  it.each([
    ["a text file renamed to .png", "a.png", "text", "ATTACHMENT_BAD_TYPE"],
    [
      "an image over 5 MB",
      "big.png",
      Buffer.concat([PNG, Buffer.alloc(6 * MB)]),
      "ATTACHMENT_TOO_LARGE",
    ],
    [
      "a file over 20 MB",
      "big.bin",
      Buffer.alloc(20 * MB + 1),
      "ATTACHMENT_TOO_LARGE",
    ],
    ["Claude's credentials", ".credentials.json", "{}", "ATTACHMENT_BAD_TYPE"],
  ])("refuses %s", async (_name, fileName, content, code) => {
    expect(await attachments().add(file(fileName, content))).toMatchObject({
      error: { code },
    });
  });

  it("refuses a folder and a file that is not there", async () => {
    for (const path of [picked, join(picked, "none")]) {
      expect((await attachments().add({ path })).ok).toBe(false);
    }
  });

  it("holds at most ten, until one is removed", async () => {
    const store = attachments();
    const add = () => store.add({ name: "n.txt", bytes: Buffer.from("x") });
    const first = await add();
    for (let count = 1; count < 10; count += 1) await add();

    expect(await add()).toMatchObject({ error: { code: "ATTACHMENT_LIMIT" } });
    store.remove(first.ok ? first.value.attachmentId : "");
    expect((await add()).ok).toBe(true);
  });

  it("copies them into the chat's folder when sent", async () => {
    const store = attachments();
    const image = await store.add(file("a.png", PNG));
    const other = await store.add({
      name: "..\\..\\x.txt",
      bytes: Buffer.from("hi"),
    });
    const ids = [image, other].map((added) =>
      added.ok ? added.value.attachmentId : "",
    );

    const placed = await store.place(CHAT, ids);

    const folder = join(chats(), CHAT, "attachments");
    expect(readdirSync(folder)).toHaveLength(2);
    if (!placed.ok) throw new Error(placed.error.message);
    expect(placed.value.images).toEqual([
      { mediaType: "image/png", data: PNG.toString("base64") },
    ]);
    const [path] = placed.value.files;
    expect(path?.startsWith(folder)).toBe(true);
    expect(path?.endsWith("-x.txt")).toBe(true);
    expect(readFileSync(path ?? "", "utf8")).toBe("hi");
    expect(placed.value.summaries.map((item) => item.name)).toEqual([
      "a.png",
      "..\\..\\x.txt",
    ]);
    expect((await store.place(CHAT, ids)).ok).toBe(false);
  });

  it("removes the folder of a chat that never had a message", async () => {
    const store = attachments();
    await store.folder(CHAT);

    await store.discard(CHAT);
    expect(existsSync(join(chats(), CHAT))).toBe(false);

    await store.folder(CHAT);
    writeFileSync(join(chats(), CHAT, "events.ndjson"), "");
    await store.discard(CHAT);
    expect(existsSync(join(chats(), CHAT))).toBe(true);

    await store.discard("..");
    expect(existsSync(chats())).toBe(true);
    expect((await store.folder("..")).ok).toBe(false);
  });
});
