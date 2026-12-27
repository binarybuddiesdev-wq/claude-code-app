import { describe, expect, it } from "vitest";
import { StepFiles } from "../../../../src/main/services/step-files";
import { ok, err } from "../../../../src/shared/errors";
import { FakeEditor, FakeTextFiles } from "../../../fakes/fake-ports";

const set = () => {
  const files = new FakeTextFiles();
  const editor = new FakeEditor();
  const steps = new StepFiles({
    chats: {
      stepFile: (_chatId, toolUseId) =>
        Promise.resolve(
          toolUseId === "t1"
            ? ok({ cwd: "C:\\w", path: "C:\\w\\a.ts" })
            : err("NOT_FOUND", "No such step"),
        ),
    },
    files,
    editor,
  });
  return { steps, files, editor };
};

describe("the file of a step (F46)", () => {
  it("opens the recorded step's file, held to the chat's folder", async () => {
    const { steps, files, editor } = set();

    expect(await steps.openInEditor("c", "t1")).toEqual(ok(undefined));

    expect(files.paths).toEqual(["C:\\w C:\\w\\a.ts"]);
    expect(editor.opened).toEqual(["C:\\w\\a.ts"]);
  });

  it("opens nothing for a step that has no file", async () => {
    const { steps, editor } = set();

    expect((await steps.openInEditor("c", "t2")).ok).toBe(false);

    expect(editor.opened).toEqual([]);
  });

  it("opens nothing when the file is refused", async () => {
    const { steps, files, editor } = set();
    files.isRefused = true;

    expect((await steps.openInEditor("c", "t1")).ok).toBe(false);

    expect(editor.opened).toEqual([]);
  });
});

describe("reading a step's file (F47)", () => {
  it("gives the text of the recorded file", async () => {
    const { steps, files } = set();
    files.content = "one";

    expect(await steps.read("c", "t1")).toEqual(ok({ content: "one" }));
    expect(files.paths).toEqual(["C:\\w\\a.ts"]);
  });

  it("says a file that is gone is gone", async () => {
    const { steps } = set();

    expect(await steps.read("c", "t1")).toMatchObject({
      error: { code: "FILE_GONE" },
    });
  });

  it("reads nothing for a step that has no file", async () => {
    const { steps, files } = set();

    expect((await steps.read("c", "t2")).ok).toBe(false);

    expect(files.paths).toEqual([]);
  });
});
