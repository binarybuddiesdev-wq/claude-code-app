import { execFile } from "node:child_process";
import { realpath, stat } from "node:fs/promises";
import {
  basename,
  delimiter,
  dirname,
  isAbsolute,
  join,
  parse,
  relative,
  sep,
} from "node:path";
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
  /** Asking takes a quarter of a second or more, and a new chat asks several times. */
  const versions = new Map<string, string>();

  return {
    async locate(projectFolder) {
      const { path, isInProject } = await firstAllowed(
        candidates(env),
        cwd,
        projectFolder,
      );
      if (path === undefined) {
        return isInProject
          ? err("FOLDER_NOT_TRUSTED", "The folder contains claude.exe")
          : err("CLAUDE_NOT_FOUND", "claude.exe was not found");
      }
      // Where it may run from is checked above every time; only the version is kept.
      const file = await stat(path).catch(() => null);
      const key = `${path} ${String(file?.mtimeMs)} ${String(file?.size)}`;
      let version = versions.get(key);
      if (version === undefined) {
        // A file that cannot report a version is not a working install.
        const output = await readVersion(path).catch(() => "");
        version = /^\d+\.\d+\.\d+/.exec(output)?.[0];
        if (version !== undefined) versions.set(key, version);
      }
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

/**
 * The first candidate that may be run (S19), with its links resolved so that the file
 * checked is the file run. Where it was found and where it leads must both be allowed.
 * Nothing is executed to decide this.
 */
async function firstAllowed(
  paths: readonly string[],
  cwd: string,
  projectFolder: string | undefined,
): Promise<{ readonly path?: string; readonly isInProject: boolean }> {
  const current = [cwd, await canonical(cwd)].map((folder) =>
    folder.toLowerCase(),
  );
  const projects =
    projectFolder === undefined
      ? []
      : [projectFolder, await canonical(projectFolder)];
  let isInProject = false;
  for (const candidate of paths) {
    // A missing or unreadable candidate just means "not here".
    const found = await stat(candidate).catch(() => null);
    if (!found?.isFile()) continue;
    const path = await realpath(candidate).catch(() => null);
    if (path === null || basename(path).toLowerCase() !== EXECUTABLE) continue;
    const places = [candidate, path];
    const isHere = places.some((place) =>
      current.includes(dirname(place).toLowerCase()),
    );
    if (isHere) continue;
    const isProjects = projects.some((project) =>
      places.some((place) => isInside(project, place)),
    );
    if (isProjects) isInProject = true;
    else return { path, isInProject };
  }
  return { isInProject };
}

/** A folder that cannot be resolved is compared as written. */
function canonical(folder: string): Promise<string> {
  return realpath(folder).catch(() => folder);
}

/** `path.relative` ignores case on Windows; a child named `..x` is still inside. */
function isInside(folder: string, file: string): boolean {
  const from = relative(folder, file);
  return from !== ".." && !from.startsWith(`..${sep}`) && !isAbsolute(from);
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
