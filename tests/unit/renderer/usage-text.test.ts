import { describe as suite, expect, it } from "vitest";
import { describe } from "../../../src/renderer/features/settings/usage-text";

const now = new Date("2026-12-23T12:00:00Z");
const limit = { scope: null, percent: 1 } as const;

suite("usage wording (F25)", () => {
  it("says which day of the week it is", () => {
    const week = describe(
      { ...limit, kind: "weekly", resetsAt: "2026-12-26T12:00:00Z" },
      now,
    );

    expect(week.title).toBe("This week");
    expect(week.day?.number).toBe(5);
  });

  it("stays inside the week when the reset time has passed", () => {
    const past = describe(
      { ...limit, kind: "weekly", resetsAt: "2026-12-01T00:00:00Z" },
      now,
    );

    expect(past.day).toEqual({ at: 100, number: 7 });
  });

  it("names a session that has not started and a model's own limit", () => {
    const idle = describe({ ...limit, kind: "session", resetsAt: null }, now);
    const scoped = describe(
      { ...limit, kind: "weekly", scope: "Opus", resetsAt: null },
      now,
    );

    expect(idle.hint).toBe("Starts with your first message");
    expect(scoped.title).toBe("This week · Opus");
  });
});
