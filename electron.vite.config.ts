import { defineConfig } from "electron-vite";

export default defineConfig(({ mode }) => ({
  main: { define: { __E2E__: JSON.stringify(mode === "e2e") } },
  preload: {
    build: {
      // A sandboxed preload cannot load modules, so everything is bundled into one CommonJS file.
      externalizeDeps: false,
      // It is loaded before the first screen, so it counts in the budget (05 §8).
      minify: true,
      rolldownOptions: {
        output: { format: "cjs", entryFileNames: "[name].cjs" },
      },
    },
  },
  renderer: {
    // electron-vite leaves minifying off; 05-UI §8 budgets the start-up script.
    // No data: URLs, which the font policy (S3) would refuse.
    build: { minify: true, assetsInlineLimit: 0 },
    // No @vitejs/plugin-react: its Fast Refresh preamble is an inline script, which S3 forbids.
    oxc: { jsx: { runtime: "automatic" } },
  },
}));
