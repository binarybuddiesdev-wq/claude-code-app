import { describe, expect, it } from "vitest";
import { linesOf, marked } from "../../../src/renderer/ui/highlighted-lines";
import { highlight, languageOf } from "../../../src/renderer/ui/highlight";

describe("linesOf", () => {
  it("closes and reopens what runs over the end of a line", () => {
    expect(linesOf('<span class="c">/* a\nb */</span> x\ny')).toEqual([
      '<span class="c">/* a</span>',
      '<span class="c">b */</span> x',
      "y",
    ]);
  });

  it("keeps nested ones in order, and empty lines", () => {
    expect(
      linesOf('<span class="a"><span class="b">1\n\n2</span></span>'),
    ).toEqual([
      '<span class="a"><span class="b">1</span></span>',
      '<span class="a"><span class="b"></span></span>',
      '<span class="a"><span class="b">2</span></span>',
    ]);
  });
});

describe("hostile input", () => {
  it("gives up on colours when tags nest too deep", () => {
    expect(linesOf('<span class="a">'.repeat(100) + "\n")).toBeUndefined();
  });

  it("gives up on colours when the lines would repeat too much", () => {
    const open = '<span class="a">'.repeat(40);
    expect(linesOf(open + "\n".repeat(20_000))).toBeUndefined();
  });

  it("does not highlight a long text or a longish line", async () => {
    expect(await highlight("a = 1;\n".repeat(10_000), "ts")).toBeNull();
    expect(await highlight(`// ${"x".repeat(600)}`, "ts")).toBeNull();
  });

  it("does not highlight a text with a very long line", async () => {
    expect(
      await highlight(`const a = "${"x".repeat(3000)}";`, "ts"),
    ).toBeNull();
  });
});

describe("marked", () => {
  it("marks characters of the text, not of the HTML", () => {
    // "a<b" shown; the middle character is the entity.
    expect(marked('<span class="k">a</span>&lt;b', [[1, 2]])).toBe(
      '<span class="k">a</span><mark>&lt;</mark>b',
    );
  });

  it("never lets a mark cross a tag", () => {
    expect(marked('ab<span class="k">cd</span>ef', [[1, 5]])).toBe(
      'a<mark>b</mark><span class="k"><mark>cd</mark></span><mark>e</mark>f',
    );
  });
});

describe("languageOf", () => {
  it("is told by the file name", () => {
    expect(languageOf("C:\\a\\greet.ts")).toBe("ts");
    expect(languageOf("notes.MD")).toBe("md");
    expect(languageOf("Makefile")).toBe("");
  });
});
