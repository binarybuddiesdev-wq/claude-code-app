import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { buildEnv, claudeSettingsFile } from "../../../../src/main/claude/env";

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

  it("turns Claude Code's memory off only when asked, and never forces it on", () => {
    expect(buildEnv({}, true)).toEqual({
      CLAUDE_CODE_DISABLE_AUTO_MEMORY: "1",
    });
    expect(buildEnv({}, false)).toEqual({});
    expect(buildEnv({ CLAUDE_CODE_DISABLE_AUTO_MEMORY: "1" })).toEqual({
      CLAUDE_CODE_DISABLE_AUTO_MEMORY: "1",
    });
  });

  it("does not change the object it was given", () => {
    const parent = { NODE_OPTIONS: "x" };

    buildEnv(parent);

    expect(parent).toEqual({ NODE_OPTIONS: "x" });
  });
});

describe("claudeSettingsFile", () => {
  const usual = join("home", ".claude", "settings.json");

  it("is under the home folder by default", () => {
    expect(claudeSettingsFile({}, "home")).toBe(usual);
    expect(claudeSettingsFile({ CLAUDE_CONFIG_DIR: "" }, "home")).toBe(usual);
  });

  it("follows CLAUDE_CONFIG_DIR, which claude.exe is given too", () => {
    expect(claudeSettingsFile({ CLAUDE_CONFIG_DIR: "other" }, "home")).toBe(
      join("other", "settings.json"),
    );
  });
});

describe("file checkpoints (F49)", () => {
  const SWITCH = "CLAUDE_CODE_ENABLE_SDK_FILE_CHECKPOINTING";

  it("turns them on only when asked, and off even where the parent had them", () => {
    expect(buildEnv({}, false, true)).toEqual({ [SWITCH]: "true" });
    // An incognito chat keeps no copy of any file (F31).
    expect(buildEnv({ [SWITCH]: "true" }, false, false)).toEqual({});
  });
});
