import { promisify } from "node:util";
import { inflateRaw } from "node:zlib";
import type { DocumentType } from "../../shared/chat";

// A small zip can unpack to gigabytes, which the window would then have to hold.
const MAX_UNPACKED_BYTES = 200 * 1024 * 1024;
const MAX_ENTRIES = 10_000;
// A reader that trusts an entry's own header must find there what the list says.
const LOCAL = 0x04034b50;
const SIZES_FOLLOW = 0x0008;
// Sizes given here replace the ones checked.
const ZIP64_FIELD = 0x0001;
// What SheetJS would hand to another reader, which has no such limits.
// At any depth: it drops a leading folder and doubled slashes from a name.
const OTHER_FORMAT =
  /(?:^|\/)(?:meta-inf\/manifest\.xml|objectdata\.xml|index\/document\.iwa|index\.zip)$/;
const END_RECORD = Buffer.from([0x50, 0x4b, 0x05, 0x06]);
const ENTRY = 0x02014b50;
const STORED = 0;
const DEFLATED = 8;

const inflate = promisify(inflateRaw);

function hasZip64(extra: Buffer): boolean {
  for (
    let at = 0;
    at + 4 <= extra.length;
    at += 4 + extra.readUInt16LE(at + 2)
  ) {
    if (extra.readUInt16LE(at) === ZIP64_FIELD) return true;
  }
  return false;
}

/** The entry's packed bytes' start, when its own header agrees with the list's at `at`. */
function startOf(zip: Buffer, at: number): number | undefined {
  const local = zip.readUInt32LE(at + 42);
  if (local + 30 > zip.length || zip.readUInt32LE(local) !== LOCAL) {
    return undefined;
  }
  const nameLength = zip.readUInt16LE(local + 26);
  const start = local + 30 + nameLength + zip.readUInt16LE(local + 28);
  const listName = zip.subarray(at + 46, at + 46 + zip.readUInt16LE(at + 28));
  const listExtra = zip.subarray(
    at + 46 + listName.length,
    at + 46 + listName.length + zip.readUInt16LE(at + 30),
  );
  const areSizesAfter = (zip.readUInt16LE(local + 6) & SIZES_FOLLOW) !== 0;
  // Packed at 18 here and 20 in the list, unpacked at 22 and 24.
  const agrees = (mine: number, listed: number) =>
    mine === listed || (areSizesAfter && mine === 0);
  const isSame =
    start <= zip.length &&
    zip.readUInt16LE(local + 8) === zip.readUInt16LE(at + 10) &&
    agrees(zip.readUInt32LE(local + 18), zip.readUInt32LE(at + 20)) &&
    agrees(zip.readUInt32LE(local + 22), zip.readUInt32LE(at + 24)) &&
    zip.subarray(local + 30, local + 30 + nameLength).equals(listName) &&
    !hasZip64(zip.subarray(local + 30 + nameLength, start)) &&
    !hasZip64(listExtra);
  return isSame ? start : undefined;
}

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
  const entries: {
    name: string;
    method: number;
    packed: Buffer;
    stated: number;
  }[] = [];
  // To the end of the list, as the library reads it, whatever the count claims.
  while (at < end) {
    if (at + 46 > end || zip.readUInt32LE(at) !== ENTRY) return undefined;
    const packedSize = zip.readUInt32LE(at + 20);
    const start = startOf(zip, at);
    if (start === undefined) return undefined;
    // Entries that share bytes would be unpacked again and again.
    packedTotal += packedSize;
    if (start + packedSize > zip.length || packedTotal > zip.length) {
      return undefined;
    }
    entries.push({
      name: zip
        .subarray(at + 46, at + 46 + zip.readUInt16LE(at + 28))
        .toString("latin1")
        .replaceAll("\\", "/")
        .toLowerCase(),
      method: zip.readUInt16LE(at + 10),
      stated: zip.readUInt32LE(at + 24),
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
  const entries = zip.readUInt32LE(0) === LOCAL ? entriesOf(zip) : undefined;
  if (entries === undefined) return false;
  // A reader may set memory aside by what is stated, before unpacking anything.
  if (entries.reduce((total, each) => total + each.stated, 0) > limit) {
    return false;
  }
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

/** An Office package, and nothing in it that another reader would take first. */
function isOffice(zip: Buffer): boolean {
  const names = entriesOf(zip)?.map((each) => each.name) ?? [];
  return (
    names.includes("[content_types].xml") &&
    !names.some((name) => OTHER_FORMAT.test(name.replace(/\/{2,}/g, "/")))
  );
}

/** A document the window can draw: its ending and its bytes must agree (S47). */
export async function documentType(
  name: string,
  bytes: Uint8Array,
  limit = MAX_UNPACKED_BYTES,
): Promise<DocumentType | undefined> {
  const type = /\.(pdf|docx|pptx|xlsx)$/i.exec(name)?.[1]?.toLowerCase();
  const file = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (type === "pdf") {
    return file.subarray(0, 5).toString() === "%PDF-" ? "pdf" : undefined;
  }
  if (type !== "docx" && type !== "pptx" && type !== "xlsx") return undefined;
  if (file.length < 4 || (type === "xlsx" && !isOffice(file))) return undefined;
  return (await unpacksWithin(file, limit)) ? type : undefined;
}
