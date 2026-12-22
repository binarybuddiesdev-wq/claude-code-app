import { describe, expect, it } from "vitest";
import { nextLength } from "../../../src/renderer/features/chat/reveal";

const framesFor = (text: string) => {
  let shown = 0;
  let frames = 0;
  while (shown < text.length) {
    shown = nextLength(text, shown);
    frames += 1;
  }
  return frames;
};

describe("nextLength", () => {
  it("types a short reply over several frames", () => {
    expect(framesFor("a".repeat(60))).toBeGreaterThanOrEqual(20);
  });

  it("catches up with a long one within about five seconds", () => {
    expect(framesFor("a".repeat(20_000))).toBeLessThan(330);
  });

  it("never stops in the middle of an emoji", () => {
    expect(nextLength("a😀b", 0)).toBe(3);
  });

  it("stays within a text that became shorter", () => {
    expect(nextLength("abc", 10)).toBe(3);
  });
});
