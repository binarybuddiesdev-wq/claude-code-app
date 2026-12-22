import type { ImageType } from "../ports";

const at = (bytes: Uint8Array, start: number, expected: string) =>
  Buffer.from(expected, "latin1").every(
    (byte, index) => bytes[start + index] === byte,
  );

/** S32: by the leading bytes only; the name is not trusted. */
export function imageType(bytes: Uint8Array): ImageType | undefined {
  if (at(bytes, 0, "\x89PNG\r\n\x1a\n")) return "image/png";
  if (at(bytes, 0, "\xff\xd8\xff")) return "image/jpeg";
  if (at(bytes, 0, "GIF87a") || at(bytes, 0, "GIF89a")) return "image/gif";
  return at(bytes, 0, "RIFF") && at(bytes, 8, "WEBP")
    ? "image/webp"
    : undefined;
}

/** Declared width times height of a PNG or JPEG; undefined when it says neither. */
export function pixelCount(bytes: Uint8Array): number | undefined {
  const data = Buffer.from(bytes);
  if (imageType(bytes) === "image/png") {
    return data.length < 24
      ? undefined
      : data.readUInt32BE(16) * data.readUInt32BE(20);
  }
  // JPEG: walk the segments to the frame header, which holds the size.
  let at = 2;
  while (at + 9 < data.length && data[at] === 0xff) {
    const marker = data.readUInt8(at + 1);
    const isFrame =
      marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker);
    if (isFrame) return data.readUInt16BE(at + 5) * data.readUInt16BE(at + 7);
    at += 2 + data.readUInt16BE(at + 2);
  }
  return undefined;
}
