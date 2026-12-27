import { isAbsolute, join } from "node:path";
import { err, ok } from "../../shared/errors";
import type { Editor } from "../ports";

const CODE = ["Microsoft VS Code", "Code.exe"] as const;
// Keys, and what would make Electron or Node inside the editor run differently.
const WITHHELD = /^(ANTHROPIC_.*|NODE_OPTIONS|ELECTRON_RUN_AS_NODE)$/i;

/** Starts a program on its own; false when it could not be started. */
export type Launch = (
  executable: string,
  args: readonly string[],
  env: NodeJS.ProcessEnv,
) => Promise<boolean>;

/**
 * A text editor and nothing else: VS Code, or else Notepad. Both only show a file, so a
 * script or a program is never run by opening it (S13).
 */
export function createEditor(
  env: NodeJS.ProcessEnv,
  isThere: (path: string) => boolean,
  launch: Launch,
): Editor {
  const installed = [
    [env["LOCALAPPDATA"], "Programs"],
    [env["ProgramFiles"]],
  ].flatMap(([root, ...below]) =>
    // An unset variable would make a relative path, and run what lies there.
    root === undefined || !isAbsolute(root)
      ? []
      : [join(root, ...below.filter((part) => part !== undefined), ...CODE)],
  );
  const notepad = join(
    env["SystemRoot"] ?? "C:\\Windows",
    "System32",
    "notepad.exe",
  );
  return {
    async open(path) {
      const clean = Object.fromEntries(
        Object.entries(env).filter(([name]) => !WITHHELD.test(name)),
      );
      // VS Code loads a workspace file, with its folders and settings; Notepad shows it.
      const code = /\.code-workspace$/i.test(path)
        ? undefined
        : installed.find(isThere);
      return (await launch(code ?? notepad, [path], clean))
        ? ok(undefined)
        : err("IO_ERROR", "The editor could not be started");
    },
  };
}
