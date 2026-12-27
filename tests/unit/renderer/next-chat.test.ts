import { describe, expect, it } from "vitest";
import { nextChat } from "../../../src/renderer/features/sidebar/next-chat";

const chats = ["a", "b", "c"].map((chatId) => ({
  chatId,
  title: chatId,
  updatedAt: "",
  createdAt: "",
  isPinned: false,
  isArchived: false,
  isUnread: false,
  isScheduled: false,
  sectionId: null,
  projectId: null,
}));

describe("previous and next chat (F44)", () => {
  it.each([
    ["b", 1, "c"],
    ["b", -1, "a"],
    ["c", 1, "a"],
    ["a", -1, "c"],
    [null, 1, "a"],
    [null, -1, "c"],
    ["gone", -1, "c"],
  ] as const)("from %s by %i is %s", (open, step, expected) => {
    expect(nextChat(chats, open, step)).toBe(expected);
  });

  it("is nothing when there are no chats", () => {
    expect(nextChat([], null, 1)).toBeUndefined();
    expect(nextChat([], null, -1)).toBeUndefined();
  });
});
