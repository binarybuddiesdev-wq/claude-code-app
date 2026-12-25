import { describe, expect, it } from "vitest";
import { diffRows } from "../../../src/renderer/features/approvals/diff-rows";

const shown = (before: string, after: string, firstLine?: number) =>
  diffRows(before, after, firstLine).map(
    (row) =>
      `${String(row.oldLine ?? "")}|${String(row.newLine ?? "")}|${row.kind}|${row.text}`,
  );

describe("diffRows", () => {
  it("numbers the old and new side of each line", () => {
    expect(shown("a\nb\nc", "a\nB\nc")).toEqual([
      "1|1|same|a",
      "2||removed|b",
      "|2|added|B",
      "3|3|same|c",
    ]);
  });

  it("shows a new file as added lines only", () => {
    expect(shown("", "x\ny\n")).toEqual(["|1|added|x", "|2|added|y"]);
  });

  it("does not report a line ending as a change", () => {
    expect(shown("a\r\nb", "a\nb\n")).toEqual(["1|1|same|a", "2|2|same|b"]);
  });

  it("marks the words that differ in a line and its new form", () => {
    const rows = diffRows("say Hello, you", "say Hi, you");

    expect(rows.map((row) => row.marks)).toEqual([[[4, 9]], [[4, 6]]]);
  });

  it("marks nothing when the lines have little in common", () => {
    const rows = diffRows("alpha beta", "gamma delta epsilon");

    expect(rows.map((row) => row.marks)).toEqual([undefined, undefined]);
  });

  it("marks no words in a very long line", () => {
    const long = "word ".repeat(2000);
    const rows = diffRows(`${long}a`, `${long}b`);

    expect(rows.map((row) => row.marks)).toEqual([undefined, undefined]);
  });

  it("stops marking when a change has too much to compare", () => {
    const side = (end: string) =>
      Array.from({ length: 500 }, () => `${"same ".repeat(100)}${end}`).join(
        "\n",
      );
    const rows = diffRows(side("a"), side("b"));

    expect(rows.filter((row) => row.marks !== undefined).length).toBeLessThan(
      rows.length,
    );
    expect(rows[0]?.marks).toBeDefined();
  });

  it("counts a hidden character at its shown length", () => {
    const hidden = "\u200B".repeat(500);
    const rows = diffRows(`${hidden}a`, `${hidden}b`);

    expect(rows.map((row) => row.marks)).toEqual([undefined, undefined]);
  });

  it("compares only so many words in one change", () => {
    const side = (end: string) => `${"(. ".repeat(200)}${end}\n`.repeat(100);
    const rows = diffRows(side("a"), side("b"));

    const marked = rows.filter((row) => row.marks !== undefined).length;
    expect(marked).toBeGreaterThan(0);
    expect(marked).toBeLessThan(80);
  });

  it("can leave the words out, for a count of lines", () => {
    const rows = diffRows("say hello there", "say hi there", 1, false);

    expect(rows.map((row) => row.marks)).toEqual([undefined, undefined]);
  });

  it("starts at the line where the changed part sits", () => {
    expect(shown("a", "b", 40)).toEqual(["40||removed|a", "|40|added|b"]);
  });
});
