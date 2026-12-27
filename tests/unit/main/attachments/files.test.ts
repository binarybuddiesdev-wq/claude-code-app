import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
  linkSync,
  symlinkSync,
  realpathSync,
} from "node:fs";
import { readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { pixelCount } from "../../../../src/main/attachments/image-type";
import {
  safeName,
  suggestedName,
} from "../../../../src/main/attachments/safe-name";
import { FileAttachments } from "../../../../src/main/attachments/files";
import JSZip from "jszip";
import { documentType } from "../../../../src/main/attachments/document-type";
import {
  docxFile,
  pdfFile,
  pptxFile,
  xlsxFile,
} from "../../../support/documents";

const CHAT = "11111111-1111-4111-8111-111111111111";
/** A PNG header that declares these dimensions. */
function png(width: number, height: number): Buffer {
  const bytes = Buffer.alloc(33);
  bytes.set([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13]);
  bytes.write("IHDR", 12, "latin1");
  bytes.writeUInt32BE(width, 16);
  bytes.writeUInt32BE(height, 20);
  return bytes;
}
const PNG = png(2, 2);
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
const attachments = () =>
  new FileAttachments(chats(), () => "data:thumb", {
    now: () => new Date("2026-01-02T03:04:05Z"),
  });
const file = (name: string, content: string | Buffer) => {
  const path = join(picked, name);
  writeFileSync(path, content);
  return { path };
};

describe("declared size of the other image types (S31)", () => {
  const gif = Buffer.from("GIF89a\0\0\0\0", "latin1");
  gif.writeUInt16LE(300, 6);
  gif.writeUInt16LE(200, 8);
  const webp = (kind: string, write: (bytes: Buffer) => void) => {
    const bytes = Buffer.alloc(32);
    bytes.write("RIFF", 0, "latin1");
    bytes.write(`WEBP${kind}`, 8, "latin1");
    write(bytes);
    return bytes;
  };

  it.each([
    ["GIF", gif],
    [
      "extended WebP",
      webp("VP8X", (bytes) => {
        bytes.writeUIntLE(299, 24, 3);
        bytes.writeUIntLE(199, 27, 3);
      }),
    ],
    [
      "lossy WebP",
      webp("VP8 ", (bytes) => {
        bytes.writeUInt16LE(300, 26);
        bytes.writeUInt16LE(200, 28);
      }),
    ],
    [
      "lossless WebP",
      webp("VP8L", (bytes) => bytes.writeUInt32LE(299 + 199 * 16_384, 21)),
    ],
  ])("is read from a %s", (_name, bytes) => {
    expect(pixelCount(bytes)).toBe(60_000);
  });

  it("is unknown for a WebP of another kind", () => {
    expect(pixelCount(webp("ABCD", () => {}))).toBeUndefined();
  });
});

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
    ["n.txt", "one\n", 1],
    ["n.md", "a\nb\nc", 3],
    ["empty.txt", "", 0],
    ["n.csv", "a,b\n", undefined],
    ["n.pdf", "%PDF-1.4\n", undefined],
    ["n.bin", "a\0b", undefined],
  ])(
    "counts the lines of %s, only if it is text",
    async (name, text, lines) => {
      const added = await attachments().add(file(name, text));

      expect(added.ok && added.value.lines).toBe(lines);
    },
  );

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
    [
      "an image with far too many pixels",
      "bomb.png",
      png(50_000, 50_000),
      "ATTACHMENT_TOO_LARGE",
    ],
    [
      "a PNG with no size",
      "odd.png",
      PNG.subarray(0, 10),
      "ATTACHMENT_BAD_TYPE",
    ],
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

  it("refuses another name for Claude's credentials file", async () => {
    const real = file(".credentials.json", "{}").path;
    const hard = join(picked, "notes.txt");
    linkSync(real, hard);
    const folder = join(picked, "secret");
    mkdirSync(folder);
    writeFileSync(join(folder, ".credentials.json"), "{}");
    const junction = join(picked, "via");
    symlinkSync(folder, junction, "junction");

    for (const path of [hard, join(junction, ".credentials.json")]) {
      expect((await attachments().add({ path })).ok).toBe(false);
    }
  });

  it("holds at most forty waiting to be sent, until one is removed", async () => {
    const store = attachments();
    const add = () => store.add({ name: "n.txt", bytes: Buffer.from("x") });
    const first = await add();
    for (let count = 1; count < 40; count += 1) {
      expect((await add()).ok).toBe(true);
    }

    expect(await add()).toMatchObject({ error: { code: "ATTACHMENT_LIMIT" } });
    store.remove(first.ok ? first.value.attachmentId : "");
    expect((await add()).ok).toBe(true);
  });

  it("holds at most 200 MB waiting to be sent", async () => {
    const store = attachments();
    // Zeros: no lines are counted in them, which for 200 MB outlasts the test.
    const big = Buffer.alloc(20 * 1024 * 1024);
    for (let count = 0; count < 10; count += 1) {
      expect((await store.add({ name: "b.txt", bytes: big })).ok).toBe(true);
    }

    const over = await store.add({ name: "one.txt", bytes: Buffer.from("x") });

    expect(over).toMatchObject({ error: { code: "ATTACHMENT_LIMIT" } });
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

describe("start-up sweep (F31)", () => {
  it("removes what has no history and keeps what has one", async () => {
    const store = attachments();
    const saved = "22222222-2222-4222-8222-222222222222";
    await store.folder(CHAT);
    await store.folder(saved);
    writeFileSync(join(chats(), saved, "events.ndjson"), "");

    await store.sweep();

    expect(existsSync(join(chats(), CHAT))).toBe(false);
    expect(existsSync(join(chats(), saved))).toBe(true);
  });
});

describe("JPEG size as the decoder reads it (S31)", () => {
  const frame = (side: number) => [
    ...[0xff, 0xc0, 0, 11, 8],
    ...[side >> 8, side & 255, side >> 8, side & 255],
    ...[1, 1, 0, 0],
  ];
  const count = (...parts: number[]) =>
    pixelCount(Uint8Array.from([0xff, 0xd8, 0xff, ...parts.slice(1)]));

  it("reads the frame header, past fill bytes and markers with no length", () => {
    const huge = frame(50_000);

    expect(count(...huge)).toBe(2_500_000_000);
    expect(count(0xff, 0xff, ...huge)).toBe(2_500_000_000);
    expect(count(0xff, 0x01, ...huge, ...frame(1))).toBe(2_500_000_000);
    expect(count(0xff, 0xd0, ...huge)).toBe(2_500_000_000);
  });

  it.each([
    ["a marker that should not be there", [0xff, 0xd9, ...frame(1)]],
    ["a segment shorter than its own length", [0xff, 0xe0, 0, 1, ...frame(1)]],
    ["a zero size", frame(0)],
    ["no frame at all", [0xff, 0xda, 0, 2]],
  ])("gives up on %s", (_name, parts) => {
    expect(count(...parts)).toBeUndefined();
  });
});

describe("previews (F7, S34)", () => {
  const add = async (
    files: FileAttachments,
    name: string,
    bytes: Uint8Array,
  ) => {
    const added = await files.add({ name, bytes });
    if (!added.ok) throw new Error(added.error.code);
    return added.value;
  };

  it("shows an image from its own bytes and a text file as text", async () => {
    const files = attachments();
    const png = Uint8Array.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48,
      0x44, 0x52, 0, 0, 0, 1, 0, 0, 0, 1,
    ]);
    const image = await add(files, "a.png", png);
    const page = await add(files, "a.html", Buffer.from("<b>hi</b>"));

    expect(image.isPreviewable).toBe(true);
    expect(await files.preview(image.attachmentId)).toEqual({
      ok: true,
      value: {
        kind: "image",
        url: `data:image/png;base64,${Buffer.from(png).toString("base64")}`,
      },
    });
    expect(await files.preview(page.attachmentId)).toEqual({
      ok: true,
      value: { kind: "text", text: "<b>hi</b>", isCut: false },
    });
  });

  it("cuts a very long text", async () => {
    const files = attachments();
    const long = await add(files, "l.txt", Buffer.from("x".repeat(300_000)));

    const preview = await files.preview(long.attachmentId);

    expect(
      preview.ok && preview.value.kind === "text" && preview.value,
    ).toEqual({ kind: "text", text: "x".repeat(200_000), isCut: true });
  });

  it.each([
    ["d.pdf", Buffer.from("not a pdf")],
    ["d.docx", Uint8Array.from([0x50, 0x4b, 0, 0])],
  ])("has none for %s, nor for an id it does not hold", async (name, bytes) => {
    const files = attachments();
    const added = await add(files, name, bytes);

    expect(added.isPreviewable).toBeUndefined();
    expect((await files.preview(added.attachmentId)).ok).toBe(false);
    expect((await files.preview(crypto.randomUUID())).ok).toBe(false);
  });
});

describe("document previews (F7, S47)", () => {
  it.each([
    ["a.pdf", "pdf", () => Promise.resolve(pdfFile(1))],
    ["a.DOCX", "docx", () => docxFile("x")],
    ["a.pptx", "pptx", () => pptxFile(["x"])],
  ] as const)("hands %s to the window as bytes", async (name, type, make) => {
    const files = attachments();
    const bytes = await make();

    const added = await files.add({ name, bytes });
    if (!added.ok) throw new Error(added.error.code);
    const preview = await files.preview(added.value.attachmentId);

    expect(added.value.isPreviewable).toBe(true);
    expect(preview).toEqual({
      ok: true,
      value: {
        kind: "document",
        type,
        bytes,
        addedAt: "2026-01-02T03:04:05.000Z",
      },
    });
  });

  it("refuses an ending its bytes do not bear out", async () => {
    const text = Buffer.from("plain text");

    expect(await documentType("a.pdf", text)).toBeUndefined();
    expect(await documentType("a.docx", text)).toBeUndefined();
  });

  it("measures what a zip really unpacks to, whatever it states", async () => {
    const zip = Buffer.from(await docxFile("x".repeat(50_000)));
    const end = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
    // Every stated size says ten bytes.
    for (let at = zip.readUInt32LE(end + 16); at < end; at += 1) {
      if (zip.readUInt32LE(at) !== 0x02014b50) continue;
      zip.writeUInt32LE(10, at + 24);
      zip.writeUInt32LE(10, zip.readUInt32LE(at + 42) + 22);
    }

    expect(await documentType("a.docx", zip, 100_000)).toBe("docx");
    expect(await documentType("a.docx", zip, 40_000)).toBeUndefined();
  });

  it.each([
    [
      "counts fewer entries than it lists",
      (zip: Buffer, end: number) => zip.writeUInt16LE(1, end + 10),
    ],
    [
      "claims to span disks",
      (zip: Buffer, end: number) => zip.writeUInt16LE(0xffff, end + 4),
    ],
    [
      "says another number of entries on this disk",
      (zip: Buffer, end: number) => zip.writeUInt16LE(0xffff, end + 8),
    ],
    [
      "lets entries share their bytes",
      (zip: Buffer, end: number) => {
        for (let at = zip.readUInt32LE(end + 16); at < end; at += 1) {
          if (zip.readUInt32LE(at) !== 0x02014b50) continue;
          zip.writeUInt32LE(zip.length - 200, at + 20);
          zip.writeUInt32LE(0, at + 42);
        }
      },
    ],
    [
      "points its list elsewhere",
      (zip: Buffer, end: number) => zip.writeUInt32LE(0, end + 16),
    ],
    [
      "packs an entry another way",
      (zip: Buffer, end: number) =>
        zip.writeUInt16LE(12, zip.readUInt32LE(end + 16) + 10),
    ],
  ])("refuses a zip that %s", async (_what, spoil) => {
    const zip = Buffer.from(await docxFile("x"));
    spoil(zip, zip.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06])));

    expect(await documentType("a.docx", zip)).toBeUndefined();
  });

  it("refuses a zip with bytes in front of it", async () => {
    const zip = Buffer.concat([Buffer.from("junk"), await docxFile("x")]);

    expect(await documentType("a.docx", zip)).toBeUndefined();
  });
});

describe("saving a copy (F7)", () => {
  it("writes the file where the user says, and nothing when cancelled", async () => {
    const service = attachments();
    const added = await service.add({
      name: "a.txt",
      bytes: Buffer.from("kept"),
    });
    if (!added.ok) throw new Error("not added");
    const target = join(tmpdir(), `${crypto.randomUUID()}.txt`);
    const names: string[] = [];

    await service.save(added.value.attachmentId, (name) => {
      names.push(name);
      return Promise.resolve(null);
    });
    const saved = await service.save(added.value.attachmentId, () =>
      Promise.resolve(target),
    );

    expect(names).toEqual(["a.txt"]);
    expect(saved.ok).toBe(true);
    expect(await readFile(target, "utf8")).toBe("kept");
  });

  it("says so for a file it does not hold, or cannot write", async () => {
    const service = attachments();
    const added = await service.add({ name: "a.txt", bytes: Buffer.from("x") });
    if (!added.ok) throw new Error("not added");

    const unknown = await service.save(crypto.randomUUID(), () =>
      Promise.resolve("never"),
    );
    const unwritable = await service.save(added.value.attachmentId, () =>
      Promise.resolve(join(chats(), "no", "such", "a.txt")),
    );

    expect(unknown.ok).toBe(false);
    expect(!unwritable.ok && unwritable.error.code).toBe("IO_ERROR");
  });
});

describe("the name offered when saving (F7)", () => {
  it.each([
    ["my cv 1.pdf", "my cv 1.pdf"],
    ["..\\..\\Startup\\x.bat", "x.bat"],
    ["C:evil.txt", "C_evil.txt"],
    ["gpj\u202eexe.jpg", "gpj_exe.jpg"],
    ["CON.txt", "_CON.txt"],
    ["...", "file"],
  ])("offers %j as %j", (name, offered) => {
    expect(suggestedName(name)).toBe(offered);
  });
});

describe("the files of a sent message (F7, S31 to S34)", () => {
  const sent = async (name: string, bytes: Uint8Array) => {
    const store = attachments();
    const added = await store.add({ name, bytes });
    if (!added.ok) throw new Error(added.error.code);
    const { attachmentId } = added.value;
    const placed = await store.place(CHAT, [attachmentId]);
    if (!placed.ok) throw new Error(placed.error.code);
    const folder = join(chats(), CHAT, "attachments");
    const path = join(folder, readdirSync(folder)[0] ?? "");
    return { store, attachmentId, path, folder };
  };

  it("previews and saves the chat's copy", async () => {
    const { store, attachmentId } = await sent("n.txt", Buffer.from("hi"));

    expect(await store.preview(attachmentId, CHAT)).toEqual({
      ok: true,
      value: { kind: "text", text: "hi", isCut: false },
    });
    const target = join(root, "out.txt");
    const names: string[] = [];
    await store.save(
      attachmentId,
      (name) => {
        names.push(name);
        return Promise.resolve(target);
      },
      CHAT,
    );
    expect([names, readFileSync(target, "utf8")]).toEqual([["n.txt"], "hi"]);
  });

  it("needs the chat that holds it, and an id it knows", async () => {
    const { store, attachmentId } = await sent("n.txt", Buffer.from("hi"));

    expect((await store.preview(attachmentId)).ok).toBe(false);
    expect((await store.preview(crypto.randomUUID(), CHAT)).ok).toBe(false);
    expect((await store.preview(attachmentId, "..")).ok).toBe(false);
  });

  it("refuses a copy that was made a link to another file", async () => {
    const { store, attachmentId, path } = await sent("n.txt", Buffer.from("a"));
    rmSync(path);
    linkSync(file("other.txt", "secret").path, path);

    expect((await store.preview(attachmentId, CHAT)).ok).toBe(false);
  });

  it("refuses a folder that was turned into a junction", async () => {
    const { store, attachmentId, path, folder } = await sent(
      "n.txt",
      Buffer.from("a"),
    );
    const name = path.slice(folder.length + 1);
    const elsewhere = join(root, "elsewhere");
    mkdirSync(elsewhere);
    writeFileSync(join(elsewhere, name), "secret");
    rmSync(folder, { recursive: true });
    symlinkSync(elsewhere, folder, "junction");

    expect((await store.preview(attachmentId, CHAT)).ok).toBe(false);
  });

  it("shows the sent file whatever else is put beside it", async () => {
    const { store, attachmentId, folder } = await sent(
      "n.txt",
      Buffer.from("a"),
    );
    writeFileSync(join(folder, `${attachmentId}-0.bat`), "planted");

    expect(await store.preview(attachmentId, CHAT)).toMatchObject({
      value: { text: "a" },
    });
  });

  it.each([
    [
      "changed",
      (path: string) => {
        writeFileSync(path, "other");
      },
    ],
    [
      "renamed",
      (path: string) => {
        renameSync(path, `${path}.bat`);
      },
    ],
  ])("shows nothing of a copy that was %s", async (_, tamper) => {
    const { store, attachmentId, path } = await sent("n.txt", Buffer.from("a"));
    tamper(path);

    expect((await store.preview(attachmentId, CHAT)).ok).toBe(false);
  });

  it("keeps its record outside the folder Claude is given", async () => {
    const { attachmentId, folder } = await sent("n.txt", Buffer.from("a"));

    expect(readdirSync(folder)).toHaveLength(1);
    expect(existsSync(join(folder, "..", "sent", `${attachmentId}.json`))).toBe(
      true,
    );
  });
});

describe("a document Claude made (F41, S49)", () => {
  const chatId = "11111111-1111-4111-8111-111111111111";

  it("is kept for preview, with where it was made", async () => {
    const made = file("report.csv", "a,b\n1,2\n").path;
    const kept = attachments();

    const info = await kept.keep(chatId, made, picked);

    if (!info.ok) throw new Error(info.error.message);
    const id = info.value.attachmentId;
    expect(info.value).toMatchObject({ name: "report.csv", kind: "file" });
    expect(await kept.preview(id, chatId)).toMatchObject({
      ok: true,
      value: { kind: "text" },
    });
    expect(await kept.origin(chatId, id)).toEqual({
      ok: true,
      value: realpathSync.native(made),
    });
  });

  it("has no place to show once the file is gone, or for a made-up id", async () => {
    const made = file("report.csv", "a").path;
    const kept = attachments();
    const info = await kept.keep(chatId, made, picked);
    if (!info.ok) throw new Error(info.error.message);
    rmSync(made);

    for (const id of [info.value.attachmentId, "..\\..\\x", chatId]) {
      expect((await kept.origin(chatId, id)).ok).toBe(false);
    }
  });

  it("is refused when it is the credentials file under another path", async () => {
    const made = file(".credentials.json", "{}").path;

    expect((await attachments().keep(chatId, made, picked)).ok).toBe(false);
  });

  it("is refused when a link has taken its place since it was found", async () => {
    const outside = join(root, "outside");
    mkdirSync(outside);
    writeFileSync(join(outside, "a.csv"), "secret");
    symlinkSync(outside, join(picked, "sub"), "junction");
    const made = join(picked, "sub", "a.csv");

    expect((await attachments().keep(chatId, made, picked)).ok).toBe(false);
  });
});

describe("opening a document Claude made (F41, S13)", () => {
  const chatId = "11111111-1111-4111-8111-111111111111";

  async function kept(name: string, content: string | Buffer) {
    const made = file(name, content).path;
    const store = attachments();
    const info = await store.keep(chatId, made, picked);
    if (!info.ok) throw new Error(info.error.message);
    const id = info.value.attachmentId;
    return { made, store, id, open: () => store.openable(chatId, id) };
  }

  it("gives the recorded place of a document whose bytes agree", async () => {
    const sheet = await kept(
      "p.xlsx",
      Buffer.from(await xlsxFile({ a: [["x"]] })),
    );
    const table = await kept("p.csv", "a,b\n");

    expect(await sheet.open()).toEqual({
      ok: true,
      value: realpathSync.native(sheet.made),
    });
    expect((await table.open()).ok).toBe(true);
  });

  it("follows the file as it is now, edits included", async () => {
    const { made, open } = await kept("p.pdf", Buffer.from(pdfFile(1)));
    writeFileSync(made, pdfFile(2));

    expect((await open()).ok).toBe(true);
  });

  it.each(["setup.exe", "run.bat", "notes.txt", "macro.docm", "link.lnk"])(
    "refuses %s, whatever recorded it",
    async (name) => {
      const { open } = await kept(name, "x");

      expect(await open()).toMatchObject({ error: { code: "OPEN_FAILED" } });
    },
  );

  it.each([
    ["p.docx", "MZ this is a program"],
    ["p.pdf", "MZ this is a program"],
    ["p.csv", "a\0b"],
  ])("refuses %s when its first bytes disagree", async (name, content) => {
    const { open } = await kept(name, content);

    expect(await open()).toMatchObject({ error: { code: "OPEN_FAILED" } });
  });

  it("refuses a second hard link put in its place", async () => {
    const { made, open } = await kept("p.csv", "a");
    const other = file("other.csv", "b").path;
    rmSync(made);
    linkSync(other, made);

    expect((await open()).ok).toBe(false);
  });

  it("says so when the file is gone, and knows no made-up id", async () => {
    const { made, store, open } = await kept("p.csv", "a");
    rmSync(made);

    expect(await open()).toMatchObject({ error: { code: "FILE_GONE" } });
    expect((await store.openable(chatId, "..\\..\\x")).ok).toBe(false);
  });

  it("never opens a file the user attached", async () => {
    const store = attachments();
    const added = await store.add(file("mine.csv", "a"));
    if (!added.ok) throw new Error(added.error.message);
    await store.place(chatId, [added.value.attachmentId]);

    expect((await store.openable(chatId, added.value.attachmentId)).ok).toBe(
      false,
    );
  });
});

describe("an Excel file (F41, S47)", () => {
  it("is previewed by the window, from its bytes", async () => {
    const bytes = await xlsxFile({ a: [["x"]] });

    expect(await documentType("a.xlsx", bytes)).toBe("xlsx");
    expect(await documentType("a.xlsx", Buffer.from("hello"))).toBeUndefined();
  });

  it("is refused when the sizes its list states are over the limit", async () => {
    const zip = Buffer.from(await xlsxFile({ a: [["x"]] }));
    // The first entry of the list claims far more than it holds.
    zip.writeUInt32LE(
      0xf000_0000,
      zip.indexOf(Buffer.from([0x50, 0x4b, 1, 2])) + 24,
    );

    expect(await documentType("a.xlsx", zip)).toBeUndefined();
  });
});

// SheetJS reads each entry's own header, not the list main measures by.
describe("a zip that tells its two headers apart (S47)", () => {
  const sheet = async () => Buffer.from(await xlsxFile({ a: [["x"]] }));
  const listAt = (zip: Buffer) => zip.indexOf(Buffer.from([0x50, 0x4b, 1, 2]));

  it.each([
    ["method", (zip: Buffer) => zip.writeUInt16LE(0, 8)],
    ["packed size", (zip: Buffer) => zip.writeUInt32LE(5, 18)],
    ["unpacked size", (zip: Buffer) => zip.writeUInt32LE(0xf000_0000, 22)],
    ["name", (zip: Buffer) => zip.write("!", 30)],
  ])("is refused when the %s differs", async (_, change) => {
    const zip = await sheet();
    change(zip);

    expect(await documentType("a.xlsx", zip)).toBeUndefined();
  });

  it.each(["local", "list"])(
    "is refused with zip64 sizes in the %s header",
    async (where) => {
      const zip = await sheet();
      // An extra field 0x0001 overrides the sizes a reader trusts.
      const at = where === "local" ? 0 : listAt(zip);
      const header = where === "local" ? 30 : 46;
      const nameLength = zip.readUInt16LE(at + (where === "local" ? 26 : 28));
      const extra = Buffer.from([1, 0, 0, 0]);
      const split = at + header + nameLength;
      const changed = Buffer.concat([
        zip.subarray(0, split),
        extra,
        zip.subarray(split),
      ]);
      changed.writeUInt16LE(4, at + (where === "local" ? 28 : 30));
      const end = changed.length - 22;
      // Everything after the insertion moved by four bytes.
      if (where === "list") {
        changed.writeUInt32LE(changed.readUInt32LE(end + 12) + 4, end + 12);
      }

      expect(await documentType("a.xlsx", changed)).toBeUndefined();
    },
  );

  it("is refused when it does not start as a zip", async () => {
    const zip = await sheet();
    const prefixed = Buffer.concat([Buffer.from("a,b\n1,2\n"), zip]);

    expect(await documentType("a.xlsx", prefixed)).toBeUndefined();
  });

  it.each([
    "Index/Document.iwa",
    "Index.zip",
    "META-INF/manifest.xml",
    // SheetJS reads each of these as the name without the extra part.
    "/META-INF/manifest.xml",
    "META-INF//manifest.xml",
    "META-INF\\manifest.xml",
    "Root Entry/objectdata.xml",
  ])(
    "is refused as Excel when it holds %s, which another reader would take",
    async (name) => {
      const inside = await JSZip.loadAsync(await sheet());
      inside.file(name, "x");
      const zip = await inside.generateAsync({ type: "uint8array" });

      expect(await documentType("a.xlsx", zip)).toBeUndefined();
    },
  );

  it("is refused as Excel without the part that says it is Office", async () => {
    const inside = await JSZip.loadAsync(await sheet());
    inside.remove("[Content_Types].xml");
    const zip = await inside.generateAsync({ type: "uint8array" });

    expect(await documentType("a.xlsx", zip)).toBeUndefined();
  });

  it("still takes a zip that puts sizes after each entry", async () => {
    const inside = await JSZip.loadAsync(await sheet());
    const zip = await inside.generateAsync({
      type: "uint8array",
      streamFiles: true,
      compression: "DEFLATE",
    });

    expect(await documentType("a.xlsx", zip)).toBe("xlsx");
  });
});
