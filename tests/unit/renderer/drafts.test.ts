import { describe, expect, it } from "vitest";
import {
  moveTo,
  NEW_CHAT,
  noDrafts,
  putBack,
  shownText,
  write,
} from "../../../src/renderer/stores/drafts";

describe("drafts (F2)", () => {
  it("keeps one text per chat", () => {
    const both = write(write(noDrafts, "a", "for a"), "b", "for b");

    expect(shownText({ ...both, at: "a" })).toBe("for a");
    expect(shownText({ ...both, at: "b" })).toBe("for b");
    expect(shownText(both)).toBe("");
  });

  it("takes the text along to the chat it was typed for", () => {
    const moved = moveTo(write(noDrafts, NEW_CHAT, "typed"), "a");

    expect(shownText(moved)).toBe("typed");
    expect(shownText({ ...moved, at: NEW_CHAT })).toBe("");
  });

  it("does not empty a draft by moving nothing onto it", () => {
    expect(shownText(moveTo(write(noDrafts, "a", "kept"), "a"))).toBe("kept");
  });

  it("puts a failed message before what was typed since", () => {
    const typed = write(noDrafts, NEW_CHAT, "second");

    expect(shownText(putBack(typed, NEW_CHAT, "first"))).toBe("first\nsecond");
    expect(shownText(putBack(noDrafts, NEW_CHAT, "first"))).toBe("first");
    // Only files were sent.
    expect(shownText(putBack(typed, NEW_CHAT, ""))).toBe("second");
  });
});
