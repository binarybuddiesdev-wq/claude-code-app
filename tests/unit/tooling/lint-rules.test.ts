import { ESLint } from "eslint";
import tseslint from "typescript-eslint";
import { beforeAll, describe, expect, it } from "vitest";

// The real eslint.config.mjs, with type-aware rules off because the snippets are not files on disk.
const eslint = new ESLint({
  overrideConfig: tseslint.configs.disableTypeChecked,
});

// Loading the config and its plugins is slow once; done here so no single test carries it.
beforeAll(async () => {
  await eslint.calculateConfigForFile("src/main/index.ts");
}, 60_000);

async function ruleIdsFor(filePath: string, code: string): Promise<string[]> {
  const [result] = await eslint.lintText(code, { filePath });
  return (result?.messages ?? []).map(
    (message) => message.ruleId ?? "parse-error",
  );
}

describe("layer boundaries (07 §2)", () => {
  it.each([
    ["shared importing main", "src/shared/probe.ts", 'import "../main/ports";'],
    [
      "services importing an implementation",
      "src/main/services/probe.ts",
      'import "../platform/logger";',
    ],
    [
      "ipc importing a main module other than ports",
      "src/main/ipc/probe.ts",
      'import "../security";',
    ],
    [
      "an implementation importing ipc",
      "src/main/platform/probe.ts",
      'import "../ipc/register";',
    ],
    [
      "the renderer importing main",
      "src/renderer/probe.ts",
      'import "../main/ports";',
    ],
    [
      "the preload importing main",
      "src/preload/probe.ts",
      'import "../main/ports";',
    ],
  ])("rejects %s", async (_label, filePath, code) => {
    expect(await ruleIdsFor(filePath, code)).toEqual([
      "boundaries/dependencies",
    ]);
  });

  it.each([
    [
      "services importing ports",
      "src/main/services/probe.ts",
      'import "../ports";',
    ],
    [
      "ipc importing ports and shared",
      "src/main/ipc/probe.ts",
      'import "../ports";\nimport "../../shared/errors";',
    ],
    [
      "an implementation importing ports",
      "src/main/platform/probe.ts",
      'import "../ports";',
    ],
    [
      "the composition root importing ipc and platform",
      "src/main/probe.ts",
      'import "./ipc/register";\nimport "./platform/logger";',
    ],
    [
      "the renderer importing shared",
      "src/renderer/probe.ts",
      'import "../shared/errors";',
    ],
  ])("allows %s", async (_label, filePath, code) => {
    expect(await ruleIdsFor(filePath, code)).toEqual([]);
  });

  it.each([
    ["shared importing electron", "src/shared/probe.ts", 'import "electron";'],
    [
      "services importing node:fs",
      "src/main/services/probe.ts",
      'import "node:fs";',
    ],
    [
      "services importing electron",
      "src/main/services/probe.ts",
      'import "electron";',
    ],
    [
      "ipc importing node:child_process",
      "src/main/ipc/probe.ts",
      'import "node:child_process";',
    ],
    [
      "the renderer importing electron",
      "src/renderer/probe.ts",
      'import "electron";',
    ],
    [
      "the renderer importing node:fs/promises",
      "src/renderer/probe.ts",
      'import "node:fs/promises";',
    ],
  ])("rejects %s", async (_label, filePath, code) => {
    expect(await ruleIdsFor(filePath, code)).toEqual(["no-restricted-imports"]);
  });
});

describe("test hygiene (07 §8.1)", () => {
  it.each([
    [
      "a focused unit test",
      'import { it } from "vitest";\nit.only("x", () => {});',
      "vitest/no-focused-tests",
    ],
    [
      "a skipped unit test",
      'import { it } from "vitest";\nit.skip("x", () => {});',
      "vitest/no-disabled-tests",
    ],
    [
      "a commented-out unit test",
      '// it("x", () => {});',
      "vitest/no-commented-out-tests",
    ],
  ])("rejects %s", async (_label, code, ruleId) => {
    expect(await ruleIdsFor("tests/unit/probe.test.ts", code)).toEqual([
      ruleId,
    ]);
  });

  it.each([
    [
      "test.only",
      'import { test } from "@playwright/test";\ntest.only("x", () => {});',
    ],
    [
      "test.skip",
      'import { test } from "@playwright/test";\ntest.skip("x", () => {});',
    ],
    [
      "test.fixme",
      'import { test } from "@playwright/test";\ntest.fixme("x", () => {});',
    ],
    [
      "test.describe.only",
      'import { test } from "@playwright/test";\ntest.describe.only("x", () => {});',
    ],
    [
      "test.describe.skip",
      'import { test } from "@playwright/test";\ntest.describe.skip("x", () => {});',
    ],
  ])("rejects %s in an end-to-end spec", async (_label, code) => {
    expect(await ruleIdsFor("tests/e2e/probe.spec.ts", code)).toEqual([
      "no-restricted-syntax",
    ]);
  });
});

describe("forbidden constructs (07 §10)", () => {
  it("ignores eslint-disable comments", async () => {
    const code = "// eslint-disable-next-line no-console\nconsole.log(1);";

    expect(await ruleIdsFor("src/main/probe.ts", code)).toContain("no-console");
  });

  it("rejects a default export outside config files", async () => {
    expect(await ruleIdsFor("src/main/probe.ts", "export default 1;")).toEqual([
      "no-restricted-syntax",
    ]);
  });
});
