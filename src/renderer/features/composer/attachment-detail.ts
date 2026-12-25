import type { Attachment } from "../../../shared/chat";

/** As the desktop app writes it: "30 bytes", "21.9 kB", "5.6 MB". */
export const sizeOf = (bytes: number) =>
  bytes < 1000
    ? `${String(bytes)} ${bytes === 1 ? "byte" : "bytes"}`
    : bytes < 1_000_000
      ? `${(bytes / 1000).toFixed(1)} kB`
      : `${(bytes / 1_000_000).toFixed(1)} MB`;

export const linesOf = ({ lines }: Attachment) =>
  lines === undefined
    ? undefined
    : `${String(lines)} ${lines === 1 ? "line" : "lines"}`;
