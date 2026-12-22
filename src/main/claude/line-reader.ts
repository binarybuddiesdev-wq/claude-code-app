const NEWLINE = 0x0a;

/**
 * Turns stdout chunks into lines. It splits bytes and decodes whole lines only, so a
 * character cut between two chunks stays intact. Line length is not capped (03 §3).
 */
export function createLineReader(
  onLine: (line: string) => void,
): (chunk: Buffer) => void {
  let parts: Buffer[] = [];

  return (chunk) => {
    let from = 0;
    for (
      let at = chunk.indexOf(NEWLINE, from);
      at !== -1;
      at = chunk.indexOf(NEWLINE, from)
    ) {
      parts.push(chunk.subarray(from, at));
      const line = Buffer.concat(parts).toString("utf8").replace(/\r$/, "");
      parts = [];
      from = at + 1;
      if (line !== "") onLine(line);
    }
    if (from < chunk.length) parts.push(chunk.subarray(from));
  };
}
