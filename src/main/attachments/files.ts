import { createHash } from "node:crypto";
import {
  access,
  lstat,
  mkdir,
  open,
  realpath,
  rm,
  writeFile,
  readdir,
  readFile,
} from "node:fs/promises";
import { basename, dirname, extname, join, relative } from "node:path";
import { z } from "zod";
import type {
  Attachment,
  AttachmentPreview,
  DocumentType,
} from "../../shared/chat";
import { err, ok, type Result } from "../../shared/errors";
import type {
  Attachments,
  AttachmentSource,
  ImageType,
  PlacedAttachments,
  Thumbnail,
  Clock,
} from "../ports";
import { documentType } from "./document-type";
import { imageType, pixelCount } from "./image-type";
import { safeName, suggestedName } from "./safe-name";

// S31. main enforces these; the window only repeats them in words.
// Waiting to be sent, over every chat's box; ten per message is checked on sending.
const MAX_WAITING = 40;
const MAX_WAITING_BYTES = 200 * 1024 * 1024;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_FILE_BYTES = 20 * 1024 * 1024;
// The thumbnail decodes it: this bounds the memory a small file can ask for.
const MAX_PIXELS = 40_000_000;
const IMAGE_NAME = /\.(?:png|jpe?g|gif|webp)$/i;
// S13: nothing here can hold a macro that runs. The bytes each must start with.
const OPENED_BY: Readonly<Record<string, string>> = {
  docx: "PK\u0003\u0004",
  xlsx: "PK\u0003\u0004",
  pptx: "PK\u0003\u0004",
  pdf: "%PDF-",
  csv: "",
};

/** What a preview or a saved copy is made from. */
interface Kept {
  readonly name: string;
  readonly bytes: Uint8Array;
  readonly mediaType: ImageType | undefined;
  readonly documentType: DocumentType | undefined;
  readonly canPreview: boolean;
  readonly addedAt: string;
}

interface Staged extends Kept {
  readonly info: Attachment;
}

const tooLarge = () =>
  err("ATTACHMENT_TOO_LARGE", "The file is over the limit");
const badType = () => err("ATTACHMENT_BAD_TYPE", "The file cannot be attached");

// Never read, whatever it is chosen for (project rule 4).
const isSecret = (name: string) =>
  name.toLowerCase().startsWith(".credentials.json");

/** Shown with their size instead: tables, and documents that are not read as lines. */
const NOT_IN_LINES = /\.(?:csv|tsv|pdf)$/i;

// Enough to read; more would only slow the window down.
const MAX_PREVIEW_CHARACTERS = 200_000;

function countedLines(name: string, bytes: Uint8Array): { lines?: number } {
  if (NOT_IN_LINES.test(name) || bytes.includes(0)) return {};
  let lines = 0;
  for (const byte of bytes) if (byte === 10) lines += 1;
  const isOpenEnded = bytes.length > 0 && bytes.at(-1) !== 10;
  return { lines: isOpenEnded ? lines + 1 : lines };
}

/** What was sent, to hold the stored copy to. */
const SentSchema = z.object({
  name: z.string(),
  sha256: z.string(),
  /** Where Claude made it; absent for a file the user attached (F41). */
  origin: z.string().optional(),
});

const digest = (bytes: Uint8Array) =>
  createHash("sha256").update(bytes).digest("hex");
const storedName = (attachmentId: string, name: string) =>
  `${attachmentId}-${safeName(name)}`;
// Beside the attachment folder, not in it: only that one is given to Claude.
const recordPath = (chat: string, attachmentId: string) =>
  join(chat, "sent", `${attachmentId}.json`);

/** What the bytes are, and whether they may be taken (S31). */
async function examine(
  name: string,
  bytes: Uint8Array,
): Promise<Result<Pick<Kept, "mediaType" | "documentType" | "canPreview">>> {
  const mediaType = imageType(bytes);
  if (mediaType === undefined && IMAGE_NAME.test(name)) return badType();
  if (mediaType !== undefined) {
    if (bytes.length > MAX_IMAGE_BYTES) return tooLarge();
    const pixels = pixelCount(bytes);
    if (pixels === undefined) return badType();
    if (pixels > MAX_PIXELS) return tooLarge();
  }
  const type = await documentType(name, bytes);
  // An image, a document the window draws, or bytes that read as text.
  const canPreview =
    mediaType !== undefined ||
    type !== undefined ||
    (!/\.(?:pdf|docx|pptx|xlsx)$/i.test(name) && !bytes.includes(0));
  return ok({ mediaType, documentType: type, canPreview });
}

/**
 * shortcut: chosen files wait in memory (at most ten, 20 MB each) until sent;
 * stage them on disk if that weighs too much.
 */
const tooMany = () =>
  err("ATTACHMENT_LIMIT", "Too many files are waiting to be sent");

export class FileAttachments implements Attachments {
  private readonly staged = new Map<string, Staged>();

  constructor(
    private readonly root: string,
    private readonly thumbnail: Thumbnail,
    private readonly clock: Clock,
  ) {}

  async add(source: AttachmentSource): Promise<Result<Attachment>> {
    if (this.staged.size >= MAX_WAITING) return tooMany();
    const name = "path" in source ? basename(source.path) : source.name;
    if (isSecret(name)) return badType();
    const read = await this.read(source);
    if (!read.ok) return read;
    const bytes = read.value;
    const checked = await examine(name, bytes);
    if (!checked.ok) return checked;
    const { mediaType, documentType: type, canPreview } = checked.value;
    const info: Attachment = {
      attachmentId: crypto.randomUUID(),
      name,
      size: bytes.length,
      ...(mediaType === undefined
        ? {
            kind: "file",
            ...countedLines(name, bytes),
            ...(canPreview ? { isPreviewable: true } : {}),
          }
        : {
            kind: "image",
            thumbnail: this.thumbnail(bytes, mediaType),
            isPreviewable: true,
          }),
    };
    // Counted after the awaits, so several adds at once cannot pass together.
    const held = [...this.staged.values()].reduce(
      (sum, each) => sum + each.bytes.length,
      0,
    );
    if (
      this.staged.size >= MAX_WAITING ||
      held + bytes.length > MAX_WAITING_BYTES
    ) {
      return tooMany();
    }
    this.staged.set(info.attachmentId, {
      info,
      name,
      bytes,
      mediaType,
      documentType: type,
      canPreview,
      addedAt: this.clock.now().toISOString(),
    });
    return ok(info);
  }

  async preview(
    attachmentId: string,
    chatId?: string,
  ): Promise<Result<AttachmentPreview>> {
    const found =
      this.staged.get(attachmentId) ?? (await this.sent(chatId, attachmentId));
    if (found?.canPreview !== true) {
      return err("NOT_FOUND", "There is no preview of this file");
    }
    const { bytes, mediaType, documentType: type } = found;
    if (mediaType !== undefined) {
      const data = Buffer.from(bytes).toString("base64");
      return ok({ kind: "image", url: `data:${mediaType};base64,${data}` });
    }
    if (type !== undefined) {
      const { addedAt } = found;
      return ok({ kind: "document", type, bytes, addedAt });
    }
    const text = new TextDecoder().decode(bytes);
    return ok({
      kind: "text",
      text: text.slice(0, MAX_PREVIEW_CHARACTERS),
      isCut: text.length > MAX_PREVIEW_CHARACTERS,
    });
  }

  async save(
    attachmentId: string,
    choose: (name: string) => Promise<string | null>,
    chatId?: string,
  ): Promise<Result<void>> {
    const found =
      this.staged.get(attachmentId) ?? (await this.sent(chatId, attachmentId));
    if (found === undefined) return err("NOT_FOUND", "No such file");
    const target = await choose(suggestedName(found.name));
    if (target === null) return ok(undefined);
    try {
      await writeFile(target, found.bytes);
      return ok(undefined);
    } catch {
      return err("IO_ERROR", "The copy could not be written");
    }
  }

  async keep(
    chatId: string,
    path: string,
    from: string,
  ): Promise<Result<Attachment>> {
    const folder = await this.folder(chatId);
    if (!folder.ok) return folder;
    const name = basename(path);
    if (isSecret(name)) return badType();
    try {
      // Nothing below the folder may have become a link since it was looked at.
      const real = join(await realpath(from), relative(from, path));
      const read = await this.read({ path }, real);
      if (!read.ok) return read;
      const bytes = read.value;
      const checked = await examine(name, bytes);
      if (!checked.ok) return checked;
      const attachmentId = crypto.randomUUID();
      await mkdir(join(this.root, chatId, "sent"), { recursive: true });
      const copy = join(folder.value, storedName(attachmentId, name));
      if (dirname(copy) !== folder.value) return badType();
      await writeFile(copy, bytes, { flag: "wx" });
      const record = { name, sha256: digest(bytes), origin: real };
      await writeFile(
        recordPath(join(this.root, chatId), attachmentId),
        JSON.stringify(record),
      );
      return ok({
        attachmentId,
        name,
        size: bytes.length,
        kind: "file",
        ...(checked.value.canPreview ? { isPreviewable: true } : {}),
      });
    } catch {
      return err("IO_ERROR", "The file could not be kept");
    }
  }

  async openable(
    chatId: string,
    attachmentId: string,
  ): Promise<Result<string>> {
    const found = await this.origin(chatId, attachmentId);
    if (!found.ok) return found;
    const path = found.value;
    const refused = () => err("OPEN_FAILED", "The file is not opened");
    const start = OPENED_BY[extname(path).slice(1).toLowerCase()];
    if (start === undefined) return refused();
    // The path recorded must still lead to itself: a link put there since is refused.
    const read = await this.read({ path }, path);
    if (!read.ok) return refused();
    const bytes = Buffer.from(read.value);
    const agrees =
      start === ""
        ? !bytes.includes(0)
        : bytes.subarray(0, start.length).toString("latin1") === start;
    return agrees ? ok(path) : refused();
  }

  async origin(chatId: string, attachmentId: string): Promise<Result<string>> {
    const ids = z.tuple([z.uuid(), z.uuid()]);
    const gone = () => err("FILE_GONE", "The file is not there any more");
    if (!ids.safeParse([chatId, attachmentId]).success) return gone();
    try {
      const record = SentSchema.parse(
        JSON.parse(
          await readFile(
            recordPath(join(this.root, chatId), attachmentId),
            "utf8",
          ),
        ),
      );
      if (record.origin === undefined) return gone();
      await access(record.origin);
      return ok(record.origin);
    } catch {
      return gone();
    }
  }

  remove(attachmentId: string): void {
    this.staged.delete(attachmentId);
  }

  async folder(chatId: string): Promise<Result<string>> {
    // The id names a folder that can be removed, so only a UUID is accepted.
    if (!z.uuid().safeParse(chatId).success) {
      return err("NOT_FOUND", "No such chat");
    }
    const path = join(this.root, chatId, "attachments");
    try {
      await mkdir(path, { recursive: true });
      return ok(path);
    } catch {
      return err("IO_ERROR", "The attachment folder could not be made");
    }
  }

  async place(
    chatId: string,
    attachmentIds: readonly string[],
  ): Promise<Result<PlacedAttachments>> {
    const chosen = attachmentIds.flatMap((id) => this.staged.get(id) ?? []);
    if (chosen.length !== attachmentIds.length) {
      return err("NOT_FOUND", "An attachment is no longer there");
    }
    const folder = await this.folder(chatId);
    if (!folder.ok) return folder;
    const placed: PlacedAttachments = { images: [], files: [], summaries: [] };
    const written: string[] = [];
    try {
      await mkdir(join(this.root, chatId, "sent"), { recursive: true });
      for (const { info, bytes, mediaType } of chosen) {
        // Safe by construction: a UUID, a dash and a name with no separators.
        const path = join(
          folder.value,
          storedName(info.attachmentId, info.name),
        );
        // Checked as well, so a fault in the name cannot reach outside (S33).
        if (dirname(path) !== folder.value) return badType();
        await writeFile(path, bytes, { flag: "wx" });
        written.push(path);
        const record = { name: info.name, sha256: digest(bytes) };
        await writeFile(
          recordPath(join(this.root, chatId), info.attachmentId),
          JSON.stringify(record),
        );
        placed.summaries.push(info);
        if (mediaType === undefined) placed.files.push(path);
        else {
          const data = Buffer.from(bytes).toString("base64");
          placed.images.push({ mediaType, data });
        }
      }
    } catch {
      // Or the next try would find them there and fail for good.
      await Promise.all(written.map((path) => rm(path, { force: true })));
      return err("IO_ERROR", "An attachment could not be copied");
    }
    for (const id of attachmentIds) this.staged.delete(id);
    return ok(placed);
  }

  async discard(chatId: string): Promise<Result<void>> {
    if (!z.uuid().safeParse(chatId).success) {
      return err("NOT_FOUND", "No such chat");
    }
    const folder = join(this.root, chatId);
    try {
      // A chat with a history is only removed by deleting it.
      await access(join(folder, "events.ndjson"));
      return ok(undefined);
    } catch {
      try {
        // Retried, as a scanner or the process just ended may still hold a file.
        const options = { recursive: true, force: true, maxRetries: 5 };
        await rm(folder, options);
        return ok(undefined);
      } catch {
        return err("IO_ERROR", "Attached files could not be removed");
      }
    }
  }

  /** At start-up: what a crash or a failed removal left behind (F31). */
  async sweep(): Promise<void> {
    const names = await readdir(this.root).catch(() => []);
    await Promise.all(names.map((name) => this.discard(name)));
  }

  /**
   * The chat's own copy of a sent file. Claude's tools can write in that folder, so only
   * the recorded name with the recorded content is shown, and a link is refused (S33).
   */
  private async sent(
    chatId: string | undefined,
    attachmentId: string,
  ): Promise<Kept | undefined> {
    const ids = z.tuple([z.uuid(), z.uuid()]);
    if (!ids.safeParse([chatId, attachmentId]).success) return undefined;
    try {
      const chat = join(this.root, chatId ?? "");
      const record = SentSchema.parse(
        JSON.parse(await readFile(recordPath(chat, attachmentId), "utf8")),
      );
      const stored = storedName(attachmentId, record.name);
      const path = join(chat, "attachments", stored);
      const entry = await lstat(path);
      if (!entry.isFile()) return undefined;
      // Neither the file nor a folder above it below the chats may be a link.
      const real = join(await realpath(this.root), chatId ?? "", "attachments");
      const bytes = await this.read({ path }, join(real, stored));
      if (!bytes.ok || digest(bytes.value) !== record.sha256) return undefined;
      const checked = await examine(record.name, bytes.value);
      if (!checked.ok) return undefined;
      const addedAt = entry.mtime.toISOString();
      const { name } = record;
      return { ...checked.value, name, bytes: bytes.value, addedAt };
    } catch {
      return undefined;
    }
  }

  /** With `expected`, a path that leads anywhere else is refused. */
  private async read(
    source: AttachmentSource,
    expected?: string,
  ): Promise<Result<Uint8Array>> {
    if ("bytes" in source) {
      return source.bytes.length > MAX_FILE_BYTES
        ? tooLarge()
        : ok(source.bytes);
    }
    try {
      // Links are followed first, so the name checked is the file that is read.
      const real = await realpath(source.path);
      if (expected !== undefined && real !== expected) return badType();
      if (isSecret(basename(real))) return badType();
      const handle = await open(real);
      try {
        const found = await handle.stat();
        // A second hard link could be the credentials file under another name.
        if (!found.isFile() || found.nlink > 1) return badType();
        // Before reading it, so a huge file is never loaded (S31).
        if (found.size > MAX_FILE_BYTES) return tooLarge();
        // An image has the lower limit, which its first bytes show (S31).
        if (found.size > MAX_IMAGE_BYTES) {
          const head = Buffer.alloc(16);
          await handle.read(head, 0, head.length, 0);
          if (imageType(head) !== undefined) return tooLarge();
        }
        const bytes = await handle.readFile();
        // Again: it may have grown since its size was taken.
        return bytes.length > MAX_FILE_BYTES ? tooLarge() : ok(bytes);
      } finally {
        await handle.close();
      }
    } catch {
      return err("IO_ERROR", "The file could not be read");
    }
  }
}
