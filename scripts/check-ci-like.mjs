// @ts-check
// Runs what CI runs, on a clean copy of the commit and without what only this PC has:
// ignored files, an installed Claude Code and its speed (release skill).
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

/** Every request to the main process is answered this late. */
const SLOW_MS = "300";

/**
 * @param {Readonly<Record<string, string | undefined>>} env this PC's
 * @param {string} home an empty folder
 * @param {(folder: string) => boolean} hasClaude
 * @returns {Record<string, string | undefined>}
 */
export function ciEnvironment(env, home, hasClaude) {
  const kept = Object.entries(env).filter(
    ([name]) => !/^(CLAUDE|ANTHROPIC|GIT_)/i.test(name),
  );
  const clean = Object.fromEntries(
    kept.map(([name, value]) =>
      name.toUpperCase() === "PATH"
        ? [
            name,
            value
              ?.split(";")
              .filter((folder) => !hasClaude(folder))
              .join(";"),
          ]
        : [name, value],
    ),
  );
  return { ...clean, USERPROFILE: home, CI: "true", E2E_IPC_DELAY_MS: SLOW_MS };
}

function main() {
  // The long form of the name: the build fails under Windows' short one (NAME~1).
  const root = realpathSync.native(mkdtempSync(join(tmpdir(), "ci-like-")));
  const copy = join(root, "repo");
  const home = join(root, "home");
  mkdirSync(home);
  const plain = Object.fromEntries(
    // A hook's git variables would point the copy's git at this repository.
    Object.entries(process.env).filter(([name]) => !name.startsWith("GIT_")),
  );
  // Only claude.exe is looked for by the app; a claude.cmd may share pnpm's folder.
  const ci = ciEnvironment(process.env, home, (folder) =>
    existsSync(join(folder, "claude.exe")),
  );
  /** @param {string} command @param {string} cwd @param {NodeJS.ProcessEnv} env */
  const run = (command, cwd, env) => {
    process.stdout.write(`ci-like: ${command}\n`);
    // A fixed command line: a shell is needed to start pnpm on Windows.
    return spawnSync(command, { cwd, env, shell: true, stdio: "inherit" })
      .status;
  };
  const steps = [
    () => run(`git clone --quiet --no-hardlinks . "${copy}"`, ".", plain),
    // With this PC's home, so that the package store is found.
    () => run("pnpm install --frozen-lockfile", copy, plain),
    () => run("pnpm gate", copy, ci),
    () => run("pnpm test:e2e", copy, ci),
  ];
  const isGreen = steps.every((step) => step() === 0);
  if (isGreen) rmSync(root, { recursive: true, force: true, maxRetries: 5 });
  else process.stdout.write(`ci-like: FAILED, the copy is left in ${root}\n`);
  process.exitCode = isGreen ? 0 : 1;
}

const entry = process.argv[1];
if (entry !== undefined && import.meta.url === pathToFileURL(entry).href) {
  main();
}
