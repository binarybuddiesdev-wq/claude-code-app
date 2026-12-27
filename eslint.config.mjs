// @ts-check
import js from "@eslint/js";
import vitest from "@vitest/eslint-plugin";
import boundaries from "eslint-plugin-boundaries";
import reactHooks from "eslint-plugin-react-hooks";
import { defineConfig, globalIgnores } from "eslint/config";
import globals from "globals";
import tseslint from "typescript-eslint";

const NO_DEFAULT_EXPORT = {
  selector: "ExportDefaultDeclaration",
  message: "Use named exports (07-CODE-DESIGN §10).",
};

const PLAYWRIGHT_FOCUS_OR_SKIP = /** @type {const} */ ([
  {
    selector:
      "CallExpression[callee.object.name='test'][callee.property.name=/^(only|skip|fixme)$/]",
    message: "No skipped, fixme or .only tests in a commit (07 §8.1).",
  },
  {
    selector:
      "CallExpression[callee.object.object.name='test'][callee.object.property.name='describe'][callee.property.name=/^(only|skip|fixme)$/]",
    message: "No skipped, fixme or .only tests in a commit (07 §8.1).",
  },
]);

/**
 * Packages a layer must not import (07 §2). Internal paths are checked by boundaries below.
 * @param {string[]} names
 * @returns {import("eslint").Linter.RulesRecord}
 */
const restrictImports = (names) => ({
  "no-restricted-imports": [
    "error",
    {
      paths: names.map((name) => ({
        name,
        message: "This layer must not import it (07-CODE-DESIGN §2).",
      })),
      patterns: [
        {
          group: names.map((name) => `${name}/*`),
          message: "This layer must not import it (07-CODE-DESIGN §2).",
        },
      ],
    },
  ],
});

// Subpaths such as node:fs/promises are covered by the `name/*` pattern.
const NODE_EFFECT_MODULES = [
  "fs",
  "node:fs",
  "child_process",
  "node:child_process",
];

export default defineConfig(
  globalIgnores([
    "out/",
    "vendor/",
    "coverage/",
    "test-results/",
    "playwright-report/",
    ".remember/",
    // Reference scripts from the protocol spikes; not part of the app (README).
    "spikes/",
  ]),

  {
    linterOptions: {
      // eslint-disable comments need the reviewer's written agreement (07 §10): they are ignored.
      noInlineConfig: true,
      reportUnusedDisableDirectives: "error",
    },
  },

  js.configs.recommended,
  tseslint.configs.strictTypeChecked,
  {
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      "@typescript-eslint/switch-exhaustiveness-check": [
        "error",
        { considerDefaultExhaustiveForUnions: false },
      ],
      "@typescript-eslint/consistent-type-assertions": [
        "error",
        { assertionStyle: "never" },
      ],
      "@typescript-eslint/ban-ts-comment": [
        "error",
        {
          "ts-expect-error": true,
          "ts-ignore": true,
          "ts-nocheck": true,
          "ts-check": false,
        },
      ],
      "@typescript-eslint/naming-convention": [
        "error",
        { selector: "default", format: ["camelCase"] },
        // The build-time constant named by 07 §8.
        {
          selector: "variable",
          filter: { regex: "^__E2E__$", match: true },
          format: null,
        },
        {
          selector: "variable",
          format: ["camelCase", "UPPER_CASE", "PascalCase"],
        },
        { selector: "function", format: ["camelCase", "PascalCase"] },
        {
          selector: "parameter",
          format: ["camelCase"],
          leadingUnderscore: "allow",
        },
        { selector: "typeLike", format: ["PascalCase"] },
        {
          selector: "classProperty",
          modifiers: ["readonly", "static"],
          format: ["UPPER_CASE"],
        },
        {
          selector: ["objectLiteralProperty", "typeProperty", "import"],
          format: null,
        },
      ],
      "no-console": "error",
      "no-restricted-syntax": ["error", NO_DEFAULT_EXPORT],
    },
  },

  // Config files are framework entry points that must export a default.
  {
    files: ["*.config.ts", "*.config.mjs"],
    rules: { "no-restricted-syntax": "off" },
  },

  {
    files: ["scripts/**/*.mjs", "*.config.ts", "*.config.mjs"],
    languageOptions: { globals: globals.node },
  },

  // Layer boundaries (07 §2) for internal imports.
  {
    files: ["src/**/*.{ts,tsx}"],
    plugins: { boundaries },
    settings: {
      "import/resolver": {
        node: { extensions: [".ts", ".tsx"] },
      },
      // Elements are folders; the deepest match wins, and imports inside one element are not checked.
      "boundaries/elements": [
        { type: "shared", pattern: "src/shared", partialMatch: false },
        { type: "renderer", pattern: "src/renderer", partialMatch: false },
        { type: "preload", pattern: "src/preload", partialMatch: false },
        { type: "ipc", pattern: "src/main/ipc", partialMatch: false },
        { type: "services", pattern: "src/main/services", partialMatch: false },
        // claude/, store/, attachments/, platform/: each its own element, so they cannot import each other.
        { type: "implementation", pattern: "src/main/*", partialMatch: false },
        { type: "main", pattern: "src/main", partialMatch: false },
      ],
      "boundaries/files": [{ pattern: "src/main/ports.ts", category: "ports" }],
    },
    rules: {
      "boundaries/dependencies": [
        "error",
        {
          default: "disallow",
          policies: [
            {
              from: { element: { type: "renderer" } },
              allow: { to: { element: { type: "shared" } } },
            },
            {
              from: { element: { type: "preload" } },
              allow: { to: { element: { type: "shared" } } },
            },
            {
              from: { element: { type: "ipc" } },
              allow: [
                { to: { element: { types: ["services", "shared"] } } },
                {
                  to: {
                    element: { type: "main" },
                    file: { categories: "ports" },
                  },
                },
              ],
            },
            {
              from: { element: { types: ["services", "implementation"] } },
              allow: [
                { to: { element: { type: "shared" } } },
                {
                  to: {
                    element: { type: "main" },
                    file: { categories: "ports" },
                  },
                },
              ],
            },
            // The composition root (main/index.ts) and main/security.ts may use every main module.
            {
              from: { element: { type: "main" } },
              allow: {
                to: {
                  element: {
                    types: ["ipc", "services", "implementation", "shared"],
                  },
                },
              },
            },
          ],
        },
      ],
    },
  },

  // Layer boundaries (07 §2) for packages.
  {
    files: ["src/shared/**/*.ts"],
    rules: restrictImports([
      "electron",
      "react",
      "react-dom",
      ...NODE_EFFECT_MODULES,
    ]),
  },
  {
    files: ["src/renderer/**/*.{ts,tsx}"],
    languageOptions: { globals: globals.browser },
    rules: restrictImports(["electron", ...NODE_EFFECT_MODULES]),
  },
  {
    files: ["src/preload/**/*.ts"],
    rules: restrictImports(["react", "react-dom", ...NODE_EFFECT_MODULES]),
  },
  {
    files: ["src/main/ipc/**/*.ts"],
    rules: restrictImports(["react", "react-dom", ...NODE_EFFECT_MODULES]),
  },
  {
    files: ["src/main/services/**/*.ts", "src/main/ports.ts"],
    rules: restrictImports([
      "electron",
      "react",
      "react-dom",
      ...NODE_EFFECT_MODULES,
    ]),
  },
  {
    files: ["src/main/{claude,store,attachments}/**/*.ts"],
    rules: restrictImports(["electron", "react", "react-dom"]),
  },
  {
    files: ["src/main/platform/**/*.ts", "src/main/*.ts"],
    rules: restrictImports(["react", "react-dom"]),
  },

  {
    files: ["src/renderer/**/*.{ts,tsx}"],
    ...reactHooks.configs.flat["recommended-latest"],
  },

  {
    files: ["tests/**/*.test.ts", "tests/**/*.test.tsx"],
    plugins: { vitest },
    rules: {
      "vitest/no-disabled-tests": "error",
      "vitest/no-focused-tests": "error",
      "vitest/no-commented-out-tests": "error",
    },
  },

  {
    files: ["tests/e2e/**/*.ts"],
    rules: {
      // Playwright reads fixture dependencies from the destructuring pattern, so `{}` is required.
      "no-empty-pattern": ["error", { allowObjectPatternsAsParameters: true }],
      "no-restricted-syntax": [
        "error",
        NO_DEFAULT_EXPORT,
        ...PLAYWRIGHT_FOCUS_OR_SKIP,
      ],
    },
  },
);
