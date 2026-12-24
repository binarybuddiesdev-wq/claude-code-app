import { describe, expect, it } from "vitest";
import { chatIdFromLink, chatLink } from "../../../src/shared/chat-link";

const ID = "22222222-2222-4222-8222-222222222222";

describe("a chat's link (F29)", () => {
  it("is read back, spaces around it and all", () => {
    expect(chatIdFromLink(` ${chatLink(ID)}\n`)).toBe(ID);
  });

  it.each([
    "hello",
    "claude-code-app://chat/",
    "claude-code-app://chat/../settings",
    `claude-code-app://chat/${ID}?x=1`,
    `https://chat/${ID}`,
  ])("refuses %s", (text) => {
    expect(chatIdFromLink(text)).toBeUndefined();
  });
});
