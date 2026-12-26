import { delimiter, join } from "node:path";

/** Whether `git.exe` is on the PATH the app was started with, as Claude Code needs. */
export function createGitFinder(
  env: Readonly<Record<string, string | undefined>>,
  exists: (path: string) => boolean,
): () => Promise<boolean> {
  return () => {
    const path = env["PATH"] ?? env["Path"] ?? "";
    return Promise.resolve(
      path
        .split(delimiter)
        .some((folder) => folder !== "" && exists(join(folder, "git.exe"))),
    );
  };
}
