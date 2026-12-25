import type { DocumentType } from "../../shared/chat";

// A small zip can unpack to gigabytes, which the window would then have to hold.
const MAX_UNPACKED_BYTES = 200 * 1024 * 1024;
const END_RECORD = 0x06054b50;
const ENTRY = 0x02014b50;

/** What the zip's own list says it unpacks to; undefined for anything else. */
function unpackedSize(bytes: Uint8Array): number | undefined {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  // The end record is 22 bytes, followed by a comment of at most 65535.
  const first = Math.max(0, bytes.length - 22 - 0xffff);
  let end = bytes.length - 22;
  while (end >= first && view.getUint32(end, true) !== END_RECORD) end -= 1;
  if (end < first) return undefined;
  const count = view.getUint16(end + 10, true);
  let at = view.getUint32(end + 16, true);
  let total = 0;
  for (let index = 0; index < count; index += 1) {
    if (at + 46 > bytes.length || view.getUint32(at, true) !== ENTRY) {
      return undefined;
    }
    total += view.getUint32(at + 24, true);
    at +=
      46 +
      view.getUint16(at + 28, true) +
      view.getUint16(at + 30, true) +
      view.getUint16(at + 32, true);
  }
  return total;
}

/** A document the window can draw: its ending and its first bytes must agree (S47). */
export function documentType(
  name: string,
  bytes: Uint8Array,
): DocumentType | undefined {
  const type = /\.(pdf|docx|pptx)$/i.exec(name)?.[1]?.toLowerCase();
  if (type === "pdf") {
    return Buffer.from(bytes.subarray(0, 5)).toString() === "%PDF-"
      ? "pdf"
      : undefined;
  }
  if (type !== "docx" && type !== "pptx") return undefined;
  const size = unpackedSize(bytes);
  return size !== undefined && size <= MAX_UNPACKED_BYTES ? type : undefined;
}
