import { describe, expect, it } from "vitest";
import { groupChats } from "../../../src/renderer/features/sidebar/chat-groups";

const chat = (title: string, at: Date) => ({
  chatId: title,
  title,
  updatedAt: at.toISOString(),
});

describe("groupChats (F8)", () => {
  it("groups by calendar day, newest group first, without empty ones", () => {
    const now = new Date(2026, 5, 15, 0, 30);
    const day = (back: number) => new Date(2026, 5, 15 - back, 0, 10);

    const groups = groupChats(
      [
        chat("a", day(0)),
        chat("b", new Date(2026, 5, 14, 23, 59)),
        chat("c", day(7)),
        chat("d", day(8)),
        chat("e", day(31)),
      ],
      now,
    );

    expect(
      groups.map(
        (group) =>
          `${group.label}: ${group.chats.map((each) => each.title).join()}`,
      ),
    ).toEqual([
      "Today: a",
      "Yesterday: b",
      "Previous 7 days: c",
      "Previous 30 days: d",
      "Older: e",
    ]);
  });
});
