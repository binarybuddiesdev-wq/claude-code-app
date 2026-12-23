import { describe, expect, it } from "vitest";
import {
  atStart,
  forget,
  replace,
  step,
  visit,
  type Place,
} from "../../../src/renderer/stores/navigation";

const chat = (chatId: string | null): Place => ({ page: "chat", chatId });
const here = (trail: typeof atStart) => trail.places[trail.at];

describe("navigation (F14)", () => {
  const trail = visit(visit(atStart, chat("a")), { page: "chats" });

  it("goes back and forward through what was visited", () => {
    const back = step(trail, -1);
    expect(back && here(back)).toEqual(chat("a"));
    const forward = back && step(back, 1);
    expect(forward && here(forward)).toEqual({ page: "chats" });
  });

  it("stops at both ends", () => {
    expect(step(atStart, -1)).toBeUndefined();
    expect(step(trail, 1)).toBeUndefined();
  });

  it("drops what was ahead when something else is visited", () => {
    const back = step(trail, -1);
    const next = back && visit(back, chat("b"));
    expect(next && step(next, 1)).toBeUndefined();
  });

  it("does not repeat the place it is at", () => {
    expect(visit(trail, { page: "chats" })).toBe(trail);
  });

  it("names the new chat once it has an id", () => {
    expect(here(replace(atStart, chat("c")))).toEqual(chat("c"));
  });

  it("leaves a deleted chat out and stays in place", () => {
    const next = forget(visit(trail, chat("a")), "a");
    expect(next.places).toEqual([chat(null), { page: "chats" }]);
    expect(next.at).toBe(1);
  });
});
