import { describe, expect, it } from "vitest";
import { stepPath } from "../../../../src/main/services/step-path";

const call = (toolUseId: string, input: Record<string, unknown>) => ({
  kind: "tool_call" as const,
  toolUseId,
  toolName: "Edit",
  input,
});

describe("the file of a step (F46, F47)", () => {
  const events = [
    call("a", { file_path: "C:\\w\\a.ts" }),
    call("b", { command: "dir" }),
    call("c", { file_path: 7 }),
  ];

  it.each([
    ["a", "C:\\w\\a.ts"],
    ["b", undefined],
    ["c", undefined],
    ["none", undefined],
  ])("of %s is %s", (toolUseId, path) => {
    expect(stepPath(events, toolUseId)).toBe(path);
  });
});
