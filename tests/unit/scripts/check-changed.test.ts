import { describe, expect, it } from "vitest";
import type { CheckPlan } from "../../../scripts/changed-files.mjs";
import { commandsFor, runChecks } from "../../../scripts/check-changed.mjs";

const targeted = (
  files: Partial<Extract<CheckPlan, { mode: "targeted" }>>,
): CheckPlan => ({
  mode: "targeted",
  formatFiles: [],
  lintFiles: [],
  typeProjects: [],
  testFiles: [],
  ...files,
});

describe("commandsFor", () => {
  it("runs the full gate and nothing else for a repo-wide change", () => {
    expect(
      commandsFor({ mode: "full", reason: "package.json changed" }),
    ).toEqual([{ name: "gate", file: "pnpm gate", args: [], shell: true }]);
  });

  it("plans nothing when there is nothing to check", () => {
    expect(commandsFor(targeted({}))).toEqual([]);
  });

  it("gives each tool only its own files, without a shell", () => {
    const commands = commandsFor(
      targeted({
        formatFiles: ["a b.md", "x.ts"],
        lintFiles: ["x.ts"],
        typeProjects: ["tsconfig.node.json"],
        testFiles: ["x.ts"],
      }),
    );

    expect(
      commands.map(({ name, args, shell }) => [name, args.slice(1), shell]),
    ).toEqual([
      ["format", ["--check", "--ignore-unknown", "a b.md", "x.ts"], false],
      ["docs", [], false],
      ["lint", ["--cache", "--no-warn-ignored", "x.ts"], false],
      ["types", ["-b", "tsconfig.node.json"], false],
      [
        "unit",
        [
          "related",
          "--run",
          "--project=unit",
          "--project=component",
          "--reporter=dot",
          "--passWithNoTests",
          "x.ts",
        ],
        false,
      ],
    ]);
  });
});

describe("runChecks", () => {
  const plan = targeted({ formatFiles: ["x.ts"], lintFiles: ["x.ts"] });

  it("reports success when every command exits with 0", () => {
    const lines: string[] = [];

    const isOk = runChecks(
      plan,
      () => 0,
      (line) => lines.push(line),
    );

    expect(isOk).toBe(true);
    expect(lines).toEqual(["format: ok", "docs: ok", "lint: ok"]);
  });

  it("runs the remaining checks after a failure and reports failure", () => {
    const lines: string[] = [];

    const isOk = runChecks(
      plan,
      (command) => (command.name === "format" ? 1 : 0),
      (line) => lines.push(line),
    );

    expect(isOk).toBe(false);
    expect(lines).toEqual(["format: FAILED", "docs: ok", "lint: ok"]);
  });

  it("treats a command that never exited normally as a failure", () => {
    expect(
      runChecks(
        plan,
        () => null,
        () => undefined,
      ),
    ).toBe(false);
  });

  it("says why it runs the full gate", () => {
    const lines: string[] = [];

    runChecks(
      { mode: "full", reason: "package.json changed" },
      () => 0,
      (line) => lines.push(line),
    );

    expect(lines).toEqual(["full gate: package.json changed", "gate: ok"]);
  });

  it("says so when there is nothing to check", () => {
    const lines: string[] = [];

    expect(
      runChecks(
        targeted({}),
        () => 1,
        (line) => lines.push(line),
      ),
    ).toBe(true);
    expect(lines).toEqual(["nothing to check"]);
  });
});
