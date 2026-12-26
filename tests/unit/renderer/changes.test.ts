import { describe, expect, it } from "vitest";
import { changedFiles } from "../../../src/renderer/features/chat/changes";
import type { Item } from "../../../src/renderer/stores/apply-event";

const user = (id: number): Item => ({ id, kind: "user", text: "go" });
const tool = (
  id: number,
  toolName: string,
  input: Record<string, unknown>,
  isError = false,
  isDone = true,
): Item => ({
  id,
  kind: "tool",
  toolUseId: `t${String(id)}`,
  toolName,
  input,
  ...(isDone ? { result: { content: "", isError, denied: false } } : {}),
});
const write = (id: number, path: string, content = "a\nb\n") =>
  tool(id, "Write", { file_path: path, content });

describe("changedFiles", () => {
  it("adds up the edits of one file, by the turn that made them", () => {
    const turns = changedFiles([
      user(0),
      write(1, "C:\\work\\a.ts"),
      tool(2, "Edit", {
        file_path: "C:\\work\\a.ts",
        old_string: "a",
        new_string: "c",
      }),
      user(3),
      write(4, "C:\\work\\b.ts", "x"),
    ]);

    expect(turns.get(0)).toMatchObject([
      { path: "C:\\work\\a.ts", added: 3, removed: 1 },
    ]);
    expect(turns.get(0)?.[0]?.edits).toHaveLength(2);
    expect(turns.get(3)).toMatchObject([{ added: 1, removed: 0 }]);
  });

  it("leaves out what failed, what has not finished and other tools", () => {
    const turns = changedFiles([
      user(0),
      tool(1, "Write", { file_path: "a", content: "x" }, true),
      tool(2, "Write", { file_path: "b", content: "x" }, false, false),
      tool(3, "Read", { file_path: "c" }),
    ]);

    expect(turns.size).toBe(0);
  });
});
