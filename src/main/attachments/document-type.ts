import { promisify } from "node:util";
import { inflateRaw } from "node:zlib";
import type { DocumentType } from "../../shared/chat";

// A small zip can unpack to gigabytes, which the window would then have to hold.
const MAX_UNPACKED_BYTES = 200 * 1024 * 1024;
const MAX_ENTRIES = 10_000;
const END_RECORD = Buffer.from([0x50, 0x4b, 0x05, 0x06]);
const ENTRY = 0x02014b50;
const STORED = 0;
const DEFLATED = 8;

const inflate = promisify(inflateRaw);

/** Where each entry's packed bytes are, or undefined for any zip not laid out plainly. */
function entriesOf(zip: Buffer) {
  const end = zip.lastIndexOf(END_RECORD);
  if (end < 0 || end + 22 > zip.length) return undefined;
  const count = zip.readUInt16LE(end + 10);
  const size = zip.readUInt32LE(end + 12);
  let at = zip.readUInt32LE(end + 16);
  // Bytes in front, a second disk or a zip64 marker, and the library would read another
  // list than this one.
  const disks = zip.readUInt16LE(end + 4) + zip.readUInt16LE(end + 6);
  const isPlain = disks === 0 && zip.readUInt16LE(end + 8) === count;
  if (!isPlain || count > MAX_ENTRIES || at + size !== end) return undefined;
  let packedTotal = 0;
  const entries: { method: number; packed: Buffer }[] = [];
  // To the end of the list, as the library reads it, whatever the count claims.
  while (at < end) {
    if (at + 46 > end || zip.readUInt32LE(at) !== ENTRY) return undefined;
    const packedSize = zip.readUInt32LE(at + 20);
    const local = zip.readUInt32LE(at + 42);
    if (local + 30 > zip.length) return undefined;
    const start =
      local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
    // Entries that share bytes would be unpacked again and again.
    packedTotal += packedSize;
    if (start + packedSize > zip.length || packedTotal > zip.length) {
      return undefined;
    }
    entries.push({
      method: zip.readUInt16LE(at + 10),
      packed: zip.subarray(start, start + packedSize),
    });
    at +=
      46 +
      zip.readUInt16LE(at + 28) +
      zip.readUInt16LE(at + 30) +
      zip.readUInt16LE(at + 32);
  }
  return entries.length === count ? entries : undefined;
}

/** Unpacks and throws away, since the sizes a zip states need not be true. */
async function unpacksWithin(zip: Buffer, limit: number): Promise<boolean> {
  const entries = entriesOf(zip);
  if (entries === undefined) return false;
  let left = limit;
  for (const { method, packed } of entries) {
    if (method === STORED) left -= packed.length;
    else if (method !== DEFLATED) return false;
    else {
      try {
        // It stops at the budget instead of filling memory first.
        const whole = await inflate(packed, {
          maxOutputLength: Math.max(left, 1),
        });
        left -= whole.length;
      } catch {
        return false;
      }
    }
    if (left < 0) return false;
  }
  return true;
}

/** A document the window can draw: its ending and its bytes must agree (S47). */
export async function documentType(
  name: string,
  bytes: Uint8Array,
  limit = MAX_UNPACKED_BYTES,
): Promise<DocumentType | undefined> {
  const type = /\.(pdf|docx|pptx)$/i.exec(name)?.[1]?.toLowerCase();
  const file = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (type === "pdf") {
    return file.subarray(0, 5).toString() === "%PDF-" ? "pdf" : undefined;
  }
  if (type !== "docx" && type !== "pptx") return undefined;
  return (await unpacksWithin(file, limit)) ? type : undefined;
}
