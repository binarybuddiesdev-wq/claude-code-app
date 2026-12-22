import { defineConfig } from "electron-vite";

export default defineConfig(({ mode }) => ({
  main: { define: { __E2E__: JSON.stringify(mode === "e2e") } },
  preload: {
    build: {
      // A sandboxed preload cannot load modules, so everything is bundled into one CommonJS file.
      externalizeDeps: false,
      rolldownOptions: {
        output: { format: "cjs", entryFileNames: "[name].cjs" },
      },
    },
  },
  renderer: {
    // No @vitejs/plugin-react: its Fast Refresh preamble is an inline script, which S3 forbids.
    oxc: { jsx: { runtime: "automatic" } },
  },
}));
