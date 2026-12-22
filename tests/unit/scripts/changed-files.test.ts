import { describe, expect, it } from "vitest";
import { parseGitStatus, planChecks } from "../../../scripts/changed-files.mjs";

// `git status --porcelain=v1 -z` separates records with NUL; a rename adds the old path as its own record.
const status = (...records: string[]) =>
  records.map((record) => `${record}\0`).join("");

describe("parseGitStatus", () => {
  it("reads modified, staged, added and untracked files", () => {
    const output = status(
      " M src/main/index.ts",
      "M  src/shared/errors.ts",
      "A  docs/x.md",
      "?? scripts/new.mjs",
    );

    expect(parseGitStatus(output)).toEqual([
      { path: "src/main/index.ts", isDeleted: false },
      { path: "src/shared/errors.ts", isDeleted: false },
      { path: "docs/x.md", isDeleted: false },
      { path: "scripts/new.mjs", isDeleted: false },
    ]);
  });

  it("marks deleted files, staged or not", () => {
    const output = status(" D src/main/old.ts", "D  src/main/gone.ts");

    expect(parseGitStatus(output)).toEqual([
      { path: "src/main/old.ts", isDeleted: true },
      { path: "src/main/gone.ts", isDeleted: true },
    ]);
  });

  it("keeps the new path of a rename and skips the old one", () => {
    const output = status(
      "R  src/main/new-name.ts",
      "src/main/old-name.ts",
      " M README.md",
    );

    expect(parseGitStatus(output)).toEqual([
      { path: "src/main/new-name.ts", isDeleted: false },
      { path: "README.md", isDeleted: false },
    ]);
  });

  it("keeps paths with spaces intact", () => {
    expect(parseGitStatus(status("?? docs/a file.md"))).toEqual([
      { path: "docs/a file.md", isDeleted: false },
    ]);
  });

  it("returns nothing for a clean tree", () => {
    expect(parseGitStatus("")).toEqual([]);
  });
});

const changed = (...paths: string[]) =>
  paths.map((path) => ({ path, isDeleted: false }));

describe("planChecks", () => {
  it.each([
    "package.json",
    "pnpm-lock.yaml",
    "pnpm-workspace.yaml",
    "tsconfig.json",
    "tsconfig.base.json",
    "tsconfig.node.json",
    "eslint.config.mjs",
    ".prettierignore",
    ".prettierrc.json",
    "electron.vite.config.ts",
    "vitest.config.ts",
    "playwright.config.ts",
  ])("runs the full gate when the repo-wide config %s changed", (path) => {
    expect(planChecks(changed("src/main/index.ts", path))).toEqual({
      mode: "full",
      reason: `${path} changed`,
    });
  });

  it("plans nothing for a clean tree", () => {
    expect(planChecks([])).toEqual({
      mode: "targeted",
      formatFiles: [],
      lintFiles: [],
      typeProjects: [],
      testFiles: [],
    });
  });

  it("only format-checks a documentation change", () => {
    expect(planChecks(changed("docs/06-PLAN.md"))).toEqual({
      mode: "targeted",
      formatFiles: ["docs/06-PLAN.md"],
      lintFiles: [],
      typeProjects: [],
      testFiles: [],
    });
  });

  it("checks a main-process file with every tool and the node project", () => {
    expect(planChecks(changed("src/main/security.ts"))).toEqual({
      mode: "targeted",
      formatFiles: ["src/main/security.ts"],
      lintFiles: ["src/main/security.ts"],
      typeProjects: ["tsconfig.node.json"],
      testFiles: ["src/main/security.ts"],
    });
  });

  it("type-checks every project that references shared when shared changes", () => {
    const plan = planChecks(changed("src/shared/errors.ts"));

    expect(plan.mode === "targeted" ? plan.typeProjects : null).toEqual([
      "tsconfig.shared.json",
      "tsconfig.node.json",
      "tsconfig.web.json",
    ]);
  });

  it.each([
    ["src/renderer/app/App.tsx", "tsconfig.web.json"],
    ["src/preload/index.ts", "tsconfig.node.json"],
    ["tests/unit/main/security.test.ts", "tsconfig.node.json"],
    ["tests/fakes/fake-logger.ts", "tsconfig.node.json"],
    ["scripts/require-pnpm.mjs", "tsconfig.node.json"],
    ["tests/e2e/fixtures.ts", "tsconfig.e2e.json"],
    ["tests/component/app.test.tsx", "tsconfig.web.json"],
    ["tests/contract/cli.test.ts", "tsconfig.node.json"],
  ])("maps %s to %s", (path, project) => {
    const plan = planChecks(changed(path));

    expect(plan.mode === "targeted" ? plan.typeProjects : null).toEqual([
      project,
    ]);
  });

  it("leaves end-to-end specs to Playwright, not vitest related", () => {
    const plan = planChecks(changed("tests/e2e/security-baseline.spec.ts"));

    expect(plan.mode === "targeted" ? plan.testFiles : null).toEqual([]);
  });

  it("type-checks the project of a deleted file but gives the path to no file-based tool", () => {
    expect(planChecks([{ path: "src/main/old.ts", isDeleted: true }])).toEqual({
      mode: "targeted",
      formatFiles: [],
      lintFiles: [],
      typeProjects: ["tsconfig.node.json"],
      testFiles: [],
    });
  });

  it("lists each project once however many of its files changed", () => {
    const plan = planChecks(
      changed(
        "src/main/index.ts",
        "src/main/security.ts",
        "src/preload/index.ts",
      ),
    );

    expect(plan.mode === "targeted" ? plan.typeProjects : null).toEqual([
      "tsconfig.node.json",
    ]);
  });
});
