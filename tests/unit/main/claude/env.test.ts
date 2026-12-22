import { describe, expect, it } from "vitest";
import { buildEnv } from "../../../../src/main/claude/env";

describe("buildEnv", () => {
  it("removes the four variables and keeps the rest (S21)", () => {
    const env = buildEnv({
      ANTHROPIC_API_KEY: "a",
      ANTHROPIC_AUTH_TOKEN: "b",
      ELECTRON_RUN_AS_NODE: "1",
      NODE_OPTIONS: "--inspect",
      PATH: "C:\\bin",
    });

    expect(env).toEqual({ PATH: "C:\\bin" });
  });

  it("removes them whatever their case, as Windows would read them", () => {
    expect(buildEnv({ anthropic_api_key: "a", Node_Options: "x" })).toEqual({});
  });

  it("does not change the object it was given", () => {
    const parent = { NODE_OPTIONS: "x" };

    buildEnv(parent);

    expect(parent).toEqual({ NODE_OPTIONS: "x" });
  });
});
