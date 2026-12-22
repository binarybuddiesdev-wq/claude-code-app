import { describe, expect, it } from "vitest";
import { createLineReader } from "../../../../src/main/claude/line-reader";

function read(chunks: readonly Buffer[]): string[] {
  const lines: string[] = [];
  const push = createLineReader((line) => lines.push(line));
  for (const chunk of chunks) push(chunk);
  return lines;
}

describe("createLineReader", () => {
  it("splits several lines in one chunk", () => {
    expect(read([Buffer.from("a\nb\n")])).toEqual(["a", "b"]);
  });

  it("joins a line cut inside a multi-byte character", () => {
    const bytes = Buffer.from('{"t":"é€"}\n');

    for (let cut = 1; cut < bytes.length; cut += 1) {
      expect(read([bytes.subarray(0, cut), bytes.subarray(cut)])).toEqual([
        '{"t":"é€"}',
      ]);
    }
  });

  it("joins a line cut inside a JSON string over three chunks", () => {
    const chunks = ['{"text":"hel', "lo wor", 'ld"}\n'].map((part) =>
      Buffer.from(part),
    );

    expect(read(chunks)).toEqual(['{"text":"hello world"}']);
  });

  it("holds an unfinished line back", () => {
    expect(read([Buffer.from("done\nhalf")])).toEqual(["done"]);
  });

  it("drops a carriage return and empty lines", () => {
    expect(read([Buffer.from("a\r\n\n\r\nb\n")])).toEqual(["a", "b"]);
  });

  it("passes a very long line whole", () => {
    const long = "x".repeat(8 * 1024 * 1024);

    expect(read([Buffer.from(long), Buffer.from("\n")])).toEqual([long]);
  });
});
