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

  it("starts at the line where the changed part sits", () => {
    expect(shown("a", "b", 40)).toEqual(["40||removed|a", "|40|added|b"]);
  });
});
