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
