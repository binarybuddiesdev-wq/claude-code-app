import { describe, expect, it } from "vitest";
import { ciEnvironment } from "../../../scripts/check-ci-like.mjs";

const mine = {
  Path: "C:\\tools;C:\\me\\.local\\bin;C:\\with-claude;C:\\node",
  USERPROFILE: "C:\\me",
  CLAUDE_CONFIG_DIR: "C:\\me\\.claude",
  ANTHROPIC_MODEL: "x",
  GIT_DIR: ".git",
  TEMP: "C:\\temp",
};
const hasClaude = (folder: string) =>
  folder.endsWith("bin") || folder.endsWith("with-claude");

describe("ciEnvironment", () => {
  const env = ciEnvironment(mine, "C:\\empty", hasClaude);

  it("hides every Claude Code and its settings, as CI has none", () => {
    expect(env["Path"]).toBe("C:\\tools;C:\\node");
    expect(env["USERPROFILE"]).toBe("C:\\empty");
    expect(env["CLAUDE_CONFIG_DIR"]).toBeUndefined();
    expect(env["ANTHROPIC_MODEL"]).toBeUndefined();
  });

  it("is marked as CI, slowed, and free of the hook's git variables", () => {
    expect(env["CI"]).toBe("true");
    expect(env["E2E_IPC_DELAY_MS"]).toBe("300");
    expect(env["GIT_DIR"]).toBeUndefined();
    expect(env["TEMP"]).toBe("C:\\temp");
  });
});
