import { describe, expect, it } from "vitest";
import { buildArgs } from "../../../../src/main/claude/args";
import type { SessionStart } from "../../../../src/main/ports";
import { MODEL_CHOICES, PERMISSION_MODES } from "../../../../src/shared/chat";

const SESSION_ID = "0f8fad5b-d9cb-469f-a165-70867728950e";
const start: SessionStart = {
  cwd: "C:\\work",
  sessionId: SESSION_ID,
  isResume: false,
  mode: "manual",
  model: "default",
  effort: "default",
  addDir: undefined,
};

const FORBIDDEN = [
  "--dangerously-skip-permissions",
  "--allow-dangerously-skip-permissions",
  "bypassPermissions",
  "dontAsk",
  "--bare",
  "--system-prompt",
  "--settings",
  "--mcp-config",
  "--plugin-dir",
  "--plugin-url",
];

describe("buildArgs", () => {
  it("keeps no transcript of an incognito chat (F31)", () => {
    expect(buildArgs(start)).not.toContain("--no-session-persistence");
    expect(buildArgs({ ...start, isIncognito: true })).toContain(
      "--no-session-persistence",
    );
  });

  it("starts an imported chat from the terminal session, as a copy (F34)", () => {
    const forkFrom = "11111111-1111-4111-8111-111111111111";

    expect(buildArgs({ ...start, forkFrom }).join(" ")).toContain(
      `--resume ${forkFrom} --fork-session --session-id ${SESSION_ID}`,
    );
    const later = buildArgs({ ...start, forkFrom, isResume: true });
    expect(later).not.toContain(forkFrom);
    expect(later).not.toContain("--fork-session");
    expect(() => buildArgs({ ...start, forkFrom: "--mcp-config" })).toThrow(
      "forkFrom",
    );
  });

  it("passes a chosen effort, and none by default (F10)", () => {
    expect(buildArgs(start)).not.toContain("--effort");
    expect(buildArgs({ ...start, effort: "high" }).join(" ")).toContain(
      "--effort high",
    );
  });

  it("builds the first start of a chat", () => {
    expect(buildArgs(start)).toEqual([
      "-p",
      "--input-format",
      "stream-json",
      "--output-format",
      "stream-json",
      "--verbose",
      "--include-partial-messages",
      "--permission-prompt-tool",
      "stdio",
      "--permission-mode",
      "manual",
      "--session-id",
      SESSION_ID,
    ]);
  });

  it("resumes a later start by the same id", () => {
    const args = buildArgs({ ...start, isResume: true });

    expect(args.slice(-2)).toEqual(["--resume", SESSION_ID]);
    expect(args).not.toContain("--session-id");
  });

  it("adds the model and the attachment folder when given", () => {
    const args = buildArgs({ ...start, model: "haiku", addDir: "C:\\att" });

    expect(args.slice(-4)).toEqual([
      "--model",
      "haiku",
      "--add-dir",
      "C:\\att",
    ]);
  });

  it("never produces a forbidden argument for any mode, model or start (S20)", () => {
    const all = PERMISSION_MODES.flatMap((mode) =>
      MODEL_CHOICES.flatMap((model) =>
        [true, false].flatMap((isResume) =>
          buildArgs({ ...start, mode, model, isResume }),
        ),
      ),
    );

    expect(all.filter((arg) => FORBIDDEN.includes(arg))).toEqual([]);
  });

  it.each(["--settings", "", "not-a-uuid"])(
    "refuses a session id that is not a UUID: %j",
    (sessionId) => {
      expect(() => buildArgs({ ...start, sessionId })).toThrow("sessionId");
    },
  );

  it.each(["", "relative\\dir"])(
    "refuses a chat folder that is not absolute, which would fall back to the app's: %j",
    (cwd) => {
      expect(() => buildArgs({ ...start, cwd })).toThrow("cwd");
    },
  );

  it.each(["--mcp-config", "relative\\dir"])(
    "refuses an attachment folder that is not absolute: %j",
    (addDir) => {
      expect(() => buildArgs({ ...start, addDir })).toThrow("addDir");
    },
  );
});
