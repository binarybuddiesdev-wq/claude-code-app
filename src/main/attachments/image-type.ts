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

/** Declared width times height; undefined when the header does not say. */
export function pixelCount(bytes: Uint8Array): number | undefined {
  const data = Buffer.from(bytes);
  switch (imageType(bytes)) {
    case "image/png":
      return data.length < 24
        ? undefined
        : data.readUInt32BE(16) * data.readUInt32BE(20);
    case "image/jpeg":
      return jpegPixels(data);
    case "image/gif":
      return data.length < 10
        ? undefined
        : data.readUInt16LE(6) * data.readUInt16LE(8);
    case "image/webp":
      return webpPixels(data);
    case undefined:
      return undefined;
  }
}

/** The three kinds of WebP each say their size in their own place. */
function webpPixels(data: Buffer): number | undefined {
  if (data.length < 30) return undefined;
  switch (data.toString("latin1", 12, 16)) {
    case "VP8X":
      return (data.readUIntLE(24, 3) + 1) * (data.readUIntLE(27, 3) + 1);
    case "VP8 ":
      return (
        (data.readUInt16LE(26) & 0x3fff) * (data.readUInt16LE(28) & 0x3fff)
      );
    case "VP8L": {
      const bits = data.readUInt32LE(21);
      return ((bits & 0x3fff) + 1) * (((bits >>> 14) & 0x3fff) + 1);
    }
    default:
      return undefined;
  }
}

/**
 * Walks the segments as the decoder does, to the frame header that holds the size.
 * Anything it does not expect gives up, and the file is refused.
 */
function jpegPixels(data: Buffer): number | undefined {
  let at = 2;
  while (at + 1 < data.length && data[at] === 0xff) {
    const marker = data.readUInt8(at + 1);
    if (marker === 0xff) {
      // A fill byte before the marker.
      at += 1;
    } else if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      // TEM and restart markers carry no length.
      at += 2;
    } else {
      const isUnexpected = marker < 0xc0 || (marker >= 0xd8 && marker <= 0xda);
      if (isUnexpected || at + 9 >= data.length) return undefined;
      const length = data.readUInt16BE(at + 2);
      const isFrame = marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker);
      if (isFrame) {
        const pixels = data.readUInt16BE(at + 5) * data.readUInt16BE(at + 7);
        return pixels === 0 ? undefined : pixels;
      }
      if (length < 2) return undefined;
      at += 2 + length;
    }
  }
  return undefined;
}
