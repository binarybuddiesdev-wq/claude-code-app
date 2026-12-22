import { describe, expect, it } from "vitest";
import { isDebuggingAsked } from "../../../src/main/security";

describe("a packaged app asked to open a debugger (S7)", () => {
  const asked = (...names: string[]) =>
    isDebuggingAsked({ hasSwitch: (name) => names.includes(name) });

  it.each(["remote-debugging-port", "remote-debugging-pipe"])(
    "notices --%s",
    (name) => {
      expect(asked(name)).toBe(true);
    },
  );

  it("starts otherwise", () => {
    expect(asked("user-data-dir")).toBe(false);
  });
});
