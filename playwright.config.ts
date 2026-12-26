import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "tests/e2e",
  // Traces and screenshots of failures go here; gitignored because they can hold local paths.
  outputDir: "test-results",
  forbidOnly: true,
  retries: 0,
  workers: 1,
  // In CI each failure is also an annotation, readable without signing in to read the log.
  reporter: process.env["CI"] === undefined ? "dot" : [["dot"], ["github"]],
  // Electron's cold start on Windows takes a few seconds; 30 s leaves room without hiding a hang.
  timeout: 30_000,
  // Assertions wait for UI that is already loaded locally; 5 s is ample and fails fast.
  expect: { timeout: 5_000 },
});
