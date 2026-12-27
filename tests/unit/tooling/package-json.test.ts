import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { z } from "zod";

const PackageJsonSchema = z.object({
  packageManager: z.string(),
  engines: z.object({ pnpm: z.string() }),
  scripts: z.record(z.string(), z.string()),
  dependencies: z.record(z.string(), z.string()),
  devDependencies: z.record(z.string(), z.string()),
});

const packageJson = PackageJsonSchema.parse(
  JSON.parse(readFileSync("package.json", "utf8")),
);

describe("package.json", () => {
  it("calls no package manager other than pnpm in its scripts (rule 13)", () => {
    const offending = Object.entries(packageJson.scripts).filter(
      ([, command]) => /\b(npm|npx|yarn)\b/.test(command),
    );

    expect(offending).toEqual([]);
  });

  it("guards installs with the pnpm-only preinstall script (rule 13)", () => {
    expect(packageJson.scripts["preinstall"]).toBe(
      "node scripts/require-pnpm.mjs",
    );
  });

  it("pins the pnpm version in packageManager and engines", () => {
    const pinned = /^pnpm@(\d+\.\d+\.\d+)$/.exec(
      packageJson.packageManager,
    )?.[1];

    expect(pinned).toBeDefined();
    expect(packageJson.engines.pnpm).toBe(pinned);
  });

  it("pins every dependency to an exact version (S41)", () => {
    const loose = Object.entries({
      ...packageJson.dependencies,
      ...packageJson.devDependencies,
    }).filter(([, version]) => !/^\d+\.\d+\.\d+$/.test(version));

    // SheetJS publishes only on its own site; the lockfile holds the file's hash.
    expect(loose).toEqual([
      ["xlsx", "https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz"],
    ]);
  });
});

describe("pnpm-workspace.yaml", () => {
  it("lets only electron run install scripts and fails on any other (S42)", () => {
    const settings = readFileSync("pnpm-workspace.yaml", "utf8")
      .split(/\r?\n/)
      .filter((line) => line !== "" && !line.trim().startsWith("#"));

    expect(settings).toEqual([
      "strictDepBuilds: true",
      "allowBuilds:",
      "  electron: true",
      // Named so that the install does not ask about it; its script never runs.
      "  electron-winstaller: false",
    ]);
  });
});
