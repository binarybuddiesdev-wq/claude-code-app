import { describe, expect, it } from "vitest";
import { ago } from "../../../src/renderer/features/chats/ago";

const now = new Date("2026-12-23T12:00:00Z");

describe("ago (F16)", () => {
  it.each([
    ["2026-12-23T11:59:40Z", "Just now"],
    ["2026-12-23T11:55:00Z", "5 minutes ago"],
    ["2026-12-23T09:00:00Z", "3 hours ago"],
    ["2026-12-22T09:00:00Z", "Yesterday"],
    ["2026-12-18T12:00:00Z", "5 days ago"],
    ["2026-09-01T12:00:00Z", "Sep 1, 2026"],
  ])("%s reads %s", (then, shown) => {
    expect(ago(then, now)).toBe(shown);
  });
});
