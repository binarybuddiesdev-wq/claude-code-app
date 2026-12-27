import { describe, expect, it } from "vitest";
import { createEditor } from "../../../../src/main/platform/editor";

const env = {
  LOCALAPPDATA: "C:\\Users\\x\\AppData\\Local",
  ProgramFiles: "C:\\Program Files",
  SystemRoot: "C:\\Windows",
  ELECTRON_RUN_AS_NODE: "1",
};

const opened = async (found: (path: string) => boolean) => {
  const runs: [string, readonly string[], NodeJS.ProcessEnv][] = [];
  const editor = createEditor(env, found, (...run) => {
    runs.push(run);
    return Promise.resolve(true);
  });
  const done = await editor.open("C:\\work\\run.bat");
  return { done, runs };
};

describe("open in editor (F46, S13)", () => {
  it("gives the file to VS Code as an argument, never to Windows to run", async () => {
    const { runs } = await opened((path) => path.includes("AppData"));

    expect(runs).toHaveLength(1);
    expect(runs[0]?.[0]).toBe(
      "C:\\Users\\x\\AppData\\Local\\Programs\\Microsoft VS Code\\Code.exe",
    );
    expect(runs[0]?.[1]).toEqual(["C:\\work\\run.bat"]);
    expect(runs[0]?.[2]).not.toHaveProperty("ELECTRON_RUN_AS_NODE");
  });

  it("uses Notepad where VS Code is not installed", async () => {
    const { runs } = await opened(() => false);

    expect(runs[0]?.[0]).toBe("C:\\Windows\\System32\\notepad.exe");
  });

  it.each(["a.code-workspace", "B.CODE-WORKSPACE"])(
    "gives %s to Notepad: VS Code would load it, not show it",
    async (name) => {
      const runs: string[] = [];
      const editor = createEditor(
        env,
        () => true,
        (executable) => {
          runs.push(executable);
          return Promise.resolve(true);
        },
      );

      await editor.open(`C:\\work\\${name}`);

      expect(runs).toEqual(["C:\\Windows\\System32\\notepad.exe"]);
    },
  );

  it("looks for no editor in a relative place when a variable is unset", async () => {
    const looked: string[] = [];
    const editor = createEditor(
      { SystemRoot: "C:\\Windows" },
      (path) => {
        looked.push(path);
        return true;
      },
      () => Promise.resolve(true),
    );

    await editor.open("C:\\a.txt");

    expect(looked).toEqual([]);
  });

  it("hands the editor no key and nothing that changes how it runs", async () => {
    let seen: NodeJS.ProcessEnv = {};
    const editor = createEditor(
      {
        Path: "p",
        Anthropic_Api_Key: "k",
        ANTHROPIC_AUTH_TOKEN: "t",
        node_options: "o",
        Electron_Run_As_Node: "1",
      },
      () => false,
      (_executable, _args, given) => {
        seen = given;
        return Promise.resolve(true);
      },
    );

    await editor.open("C:\\a.txt");

    expect(Object.keys(seen)).toEqual(["Path"]);
  });

  it("says when the editor could not be started", async () => {
    const editor = createEditor(
      env,
      () => true,
      () => Promise.resolve(false),
    );

    expect(await editor.open("C:\\a.txt")).toMatchObject({
      error: { code: "IO_ERROR" },
    });
  });
});
