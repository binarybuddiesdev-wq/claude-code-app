import { execFile } from "node:child_process";
import { realpath, stat } from "node:fs/promises";
import { delimiter, dirname, join, parse } from "node:path";
import { promisify } from "node:util";
import { err, ok } from "../../shared/errors";
import type { ClaudeLocator } from "../ports";
import { buildEnv } from "./env";

const EXECUTABLE = "claude.exe";
const VERSION_TIMEOUT_MS = 10_000;

export interface LocatorOptions {
  readonly env: Readonly<Record<string, string | undefined>>;
  /** The app's current directory, which is never searched (S19). */
  readonly cwd: string;
  /** Returns the output of `--version`; replaced in tests. */
  readonly readVersion?: (path: string) => Promise<string>;
}

export function createClaudeLocator(options: LocatorOptions): ClaudeLocator {
  const { env, cwd } = options;
  const readVersion =
    options.readVersion ?? ((path: string) => runVersion(path, env));

  return {
    async locate() {
      const path = await firstFile(candidates(env), cwd);
      if (path === undefined) {
        return err("CLAUDE_NOT_FOUND", "claude.exe was not found");
      }
      // A file that cannot report a version is not a working install.
      const output = await readVersion(path).catch(() => "");
      const version = /^\d+\.\d+\.\d+/.exec(output)?.[0];
      return version === undefined
        ? err("CLAUDE_NOT_FOUND", "claude.exe did not report a version")
        : ok({ path, version });
    },
  };
}

/** The install folder under the user's profile first, then absolute PATH entries. */
function candidates(env: LocatorOptions["env"]): string[] {
  const home = env["USERPROFILE"];
  const pathName = Object.keys(env).find((key) => key.toUpperCase() === "PATH");
  const onPath = (env[pathName ?? "PATH"] ?? "")
    .split(delimiter)
    .map((entry) => entry.replaceAll('"', ""))
    .filter(hasDriveOrShare);
  const folders =
    home === undefined ? onPath : [join(home, ".local", "bin"), ...onPath];
  return folders.map((folder) => join(folder, EXECUTABLE));
}

/** `\tools` is "absolute" to Node but depends on the current drive, so it is refused. */
function hasDriveOrShare(folder: string): boolean {
  return /^([a-z]:[\\/]|\\\\)/i.test(parse(folder).root);
}

/** The first candidate that is a file and does not sit in the current directory. */
async function firstFile(
  paths: readonly string[],
  cwd: string,
): Promise<string | undefined> {
  const current = await canonical(cwd);
  for (const path of paths) {
    // A missing or unreadable candidate just means "not here".
    const found = await stat(path).catch(() => null);
    if (!found?.isFile()) continue;
    if ((await canonical(dirname(path))) !== current) return path;
  }
  return undefined;
}

/** One spelling per folder: links resolved, and case ignored as Windows does. */
async function canonical(folder: string): Promise<string> {
  // A folder that cannot be resolved is compared as written.
  const real = await realpath(folder).catch(() => folder);
  return real.toLowerCase();
}

async function runVersion(
  path: string,
  env: LocatorOptions["env"],
): Promise<string> {
  const { stdout } = await promisify(execFile)(path, ["--version"], {
    cwd: dirname(path),
    env: buildEnv(env),
    timeout: VERSION_TIMEOUT_MS,
    windowsHide: true,
  });
  return stdout;
}
