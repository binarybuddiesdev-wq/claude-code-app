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
      include: ["src/main/claude/**"],
      thresholds: { lines: 90 },
    },
  },
});
