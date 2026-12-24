import { describe, expect, it } from "vitest";
import {
  arrange,
  DEFAULT_VIEW,
  type ListView,
} from "../../../src/renderer/features/sidebar/arrange";
import type { ChatSummary } from "../../../src/shared/ipc";

const NOW = new Date(2026, 11, 24, 12);
const ago = (days: number) =>
  new Date(NOW.getTime() - days * 86_400_000).toISOString();

const chat = (title: string, part: Partial<ChatSummary> = {}): ChatSummary => ({
  chatId: title,
  title,
  updatedAt: ago(0),
  createdAt: ago(0),
  projectId: null,
  isPinned: false,
  isArchived: false,
  isUnread: false,
  sectionId: null,
  isScheduled: false,
  ...part,
});

const CHATS = [
  chat("b today", { createdAt: ago(9) }),
  chat("a yesterday", { updatedAt: ago(1), createdAt: ago(1) }),
  chat("c old", { updatedAt: ago(40), projectId: "p1" }),
  chat("d archived", { isArchived: true }),
  chat("e scheduled", { isScheduled: true, updatedAt: ago(5) }),
  chat("f pinned", { isPinned: true }),
];

const listed = (view: Partial<ListView>) =>
  arrange(
    CHATS,
    { ...DEFAULT_VIEW, ...view },
    [{ projectId: "p1", name: "Portal" }],
    [],
    NOW,
  ).map((section) => [section.label, section.chats.map((c) => c.title)]);

describe("the chat list (F29)", () => {
  it("lists pinned chats first and leaves archived ones out", () => {
    expect(listed({})).toEqual([
      ["Pinned", ["f pinned"]],
      ["Recents", ["b today", "a yesterday", "e scheduled", "c old"]],
    ]);
  });

  it("filters by status, age and origin", () => {
    expect(listed({ status: "archived" })).toEqual([
      ["Recents", ["d archived"]],
    ]);
    expect(listed({ within: "7", scheduled: "hidden" })).toEqual([
      ["Pinned", ["f pinned"]],
      ["Recents", ["b today", "a yesterday"]],
    ]);
  });

  it("sorts by name or by when it was made", () => {
    expect(listed({ sort: "name" })[1]?.[1]).toEqual([
      "a yesterday",
      "b today",
      "c old",
      "e scheduled",
    ]);
    expect(listed({ sort: "created" })[1]?.[1]?.at(-1)).toBe("b today");
  });

  it("groups by date or by project", () => {
    expect(listed({ group: "date" }).map(([label]) => label)).toEqual([
      "Pinned",
      "Today",
      "Yesterday",
      "Previous 7 days",
      "Older",
    ]);
    expect(listed({ group: "project" }).slice(1)).toEqual([
      ["Portal", ["c old"]],
      ["No project", ["b today", "a yesterday", "e scheduled"]],
    ]);
  });
});

describe("sections in the chat list (F32)", () => {
  const SECTIONS = [
    { sectionId: "s1", name: "Work" },
    { sectionId: "s2", name: "Recents" },
  ];
  const grouped = (
    chats: readonly ChatSummary[],
    view: Partial<ListView> = {},
  ) =>
    arrange(chats, { ...DEFAULT_VIEW, ...view }, [], SECTIONS, NOW).map(
      ({ id, chats: held, note }) => [id, held.map((c) => c.title), note],
    );

  it("puts them between Pinned and the rest, in the user's order", () => {
    expect(
      grouped([
        chat("free"),
        chat("in work", { sectionId: "s1" }),
        chat("pinned", { sectionId: "s1", isPinned: true }),
        chat("of a deleted section", { sectionId: "gone" }),
      ]),
    ).toEqual([
      ["pinned", ["pinned"], undefined],
      ["s1", ["in work"], undefined],
      ["s2", [], "No chats"],
      ["recents", ["free", "of a deleted section"], undefined],
    ]);
  });

  it("groups only the chats in no section, and filters them all", () => {
    const chats = [
      chat("old", { sectionId: "s1", updatedAt: ago(40) }),
      chat("put away", { sectionId: "s2", isArchived: true }),
      chat("free"),
    ];

    expect(grouped(chats, { group: "date", within: "7" })).toEqual([
      ["s1", [], "No chats match"],
      ["s2", [], "No chats"],
      ["Today", ["free"], undefined],
    ]);
  });
});
