// @ts-check
// Effects: runs git and the tools on what changed-files selects (07-CODE-DESIGN §8.2).
import { execFileSync, spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { parseGitStatus, planChecks } from "./changed-files.mjs";

/** @typedef {import("./changed-files.mjs").CheckPlan} CheckPlan */
/** @typedef {{ readonly name: string; readonly file: string; readonly args: readonly string[]; readonly shell: boolean }} Command */

/**
 * The tools run through node from node_modules, so file names never pass through a shell.
 * @param {CheckPlan} plan
 * @returns {Command[]}
 */
export function commandsFor(plan) {
  if (plan.mode === "full") {
    // A constant command line; pnpm is a .cmd file on Windows and needs the shell.
    return [{ name: "gate", file: "pnpm gate", args: [], shell: true }];
  }
  /**
   * @param {string} name
   * @param {string} script
   * @param {readonly string[]} options
   * @param {readonly string[]} targets
   * @returns {Command[]}
   */
  const tool = (name, script, options, targets) =>
    targets.length === 0
      ? []
      : [
          {
            name,
            file: process.execPath,
            args: [`node_modules/${script}`, ...options, ...targets],
            shell: false,
          },
        ];

  return [
    ...tool(
      "format",
      "prettier/bin/prettier.cjs",
      ["--check", "--ignore-unknown"],
      plan.formatFiles,
    ),
    // Always whole: a change in the code can make any document wrong.
    ...(plan.formatFiles.length === 0
      ? []
      : [
          {
            name: "docs",
            file: process.execPath,
            args: ["scripts/check-docs.mjs"],
            shell: false,
          },
        ]),
    ...tool(
      "lint",
      "eslint/bin/eslint.js",
      ["--cache", "--no-warn-ignored"],
      plan.lintFiles,
    ),
    ...tool("types", "typescript/bin/tsc", ["-b"], plan.typeProjects),
    ...tool(
      "unit",
      "vitest/vitest.mjs",
      [
        "related",
        "--run",
        "--project=unit",
        "--project=component",
        "--reporter=dot",
        "--passWithNoTests",
      ],
      plan.testFiles,
    ),
  ];
}

/**
 * Runs every command, even after a failure, so one run reports all of them.
 * @param {CheckPlan} plan
 * @param {(command: Command) => number | null} run returns the exit code, or null if there was none
 * @param {(line: string) => void} log
 * @returns {boolean} true when every command exited with 0
 */
export function runChecks(plan, run, log) {
  if (plan.mode === "full") {
    log(`full gate: ${plan.reason}`);
  }
  const commands = commandsFor(plan);
  if (commands.length === 0) {
    log("nothing to check");
  }
  let isOk = true;
  for (const command of commands) {
    const isPassing = run(command) === 0;
    log(`${command.name}: ${isPassing ? "ok" : "FAILED"}`);
    isOk &&= isPassing;
  }
  return isOk;
}

function main() {
  const status = execFileSync(
    "git",
    ["status", "--porcelain=v1", "-z", "--untracked-files=all"],
    {
      encoding: "utf8",
    },
  );
  const isOk = runChecks(
    planChecks(parseGitStatus(status)),
    ({ file, args, shell }) =>
      spawnSync(file, args, { stdio: "inherit", shell }).status,
    (line) => process.stdout.write(`${line}\n`),
  );
  if (!isOk) {
    process.exitCode = 1;
  }
}

const entry = process.argv[1];
if (entry !== undefined && import.meta.url === pathToFileURL(entry).href) {
  main();
}
