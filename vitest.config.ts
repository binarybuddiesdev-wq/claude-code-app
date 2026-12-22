import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: "unit",
          include: ["tests/unit/**/*.test.ts"],
          environment: "node",
        },
      },
      {
        test: {
          name: "component",
          include: ["tests/component/**/*.test.tsx"],
          environment: "jsdom",
          // Class names stay as written, so tests can see the highlighter's.
          css: { modules: { classNameStrategy: "non-scoped" } },
        },
      },
      // Runs the real claude.exe and uses plan quota: only `pnpm test:contract`.
      {
        test: {
          name: "contract",
          include: ["tests/contract/**/*.test.ts"],
          environment: "node",
          testTimeout: 120_000,
          fileParallelism: false,
        },
      },
    ],
    coverage: {
      include: [
        "src/main/claude/**",
        "src/main/services/**",
        "src/renderer/stores/**",
      ],
      thresholds: { lines: 90 },
    },
  },
});
