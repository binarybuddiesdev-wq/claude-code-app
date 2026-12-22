// @ts-check
// Pure: decides what `pnpm check:changed` runs for a set of changed files (07-CODE-DESIGN §8.2).

/** @typedef {{ readonly path: string; readonly isDeleted: boolean }} ChangedFile */
/**
 * @typedef {{ readonly mode: "full"; readonly reason: string }
 *   | {
 *       readonly mode: "targeted";
 *       readonly formatFiles: string[];
 *       readonly lintFiles: string[];
 *       readonly typeProjects: string[];
 *       readonly testFiles: string[];
 *     }} CheckPlan
 */

/** Files whose change can affect every check, so only the full gate is enough. */
const REPO_WIDE_CONFIG = [
  /^package\.json$/,
  /^pnpm-lock\.yaml$/,
  /^pnpm-workspace\.yaml$/,
  /^tsconfig(\.[\w-]+)?\.json$/,
  /^eslint\.config\.mjs$/,
  /^\.prettier(rc.*|ignore)$/,
  /^electron\.vite\.config\.ts$/,
  /^vitest\.config\.ts$/,
  /^playwright\.config\.ts$/,
];

/** Which TypeScript projects contain a path; shared is referenced by node and web. */
const PROJECTS_BY_PREFIX = /** @type {const} */ ([
  [
    "src/shared/",
    ["tsconfig.shared.json", "tsconfig.node.json", "tsconfig.web.json"],
  ],
  ["src/renderer/", ["tsconfig.web.json"]],
  ["src/main/", ["tsconfig.node.json"]],
  ["src/preload/", ["tsconfig.node.json"]],
  ["tests/unit/renderer/", ["tsconfig.web.json"]],
  ["tests/unit/", ["tsconfig.node.json"]],
  ["tests/component/", ["tsconfig.web.json"]],
  ["tests/fakes/", ["tsconfig.node.json"]],
  ["scripts/", ["tsconfig.node.json"]],
  ["tests/e2e/", ["tsconfig.e2e.json"]],
  ["tests/contract/", ["tsconfig.node.json"]],
]);

const LINTABLE = /\.(ts|tsx|mjs|js)$/;
/** Files vitest can trace imports from; end-to-end specs run under Playwright instead. */
const VITEST_ROOTS = [
  "src/",
  "tests/unit/",
  "tests/component/",
  "tests/fakes/",
  "scripts/",
];

/**
 * Parses `git status --porcelain=v1 -z --untracked-files=all`.
 * @param {string} output
 * @returns {ChangedFile[]}
 */
export function parseGitStatus(output) {
  const records = output.split("\0").filter((record) => record !== "");
  /** @type {ChangedFile[]} */
  const files = [];
  for (let index = 0; index < records.length; index += 1) {
    const record = records[index] ?? "";
    const staged = record.charAt(0);
    const unstaged = record.charAt(1);
    files.push({
      path: record.slice(3),
      isDeleted: staged === "D" || unstaged === "D",
    });
    if (staged === "R" || staged === "C") {
      index += 1; // the next record is the old path of the rename or copy
    }
  }
  return files;
}

/**
 * @param {readonly ChangedFile[]} files
 * @returns {CheckPlan}
 */
export function planChecks(files) {
  const repoWide = files.find((file) =>
    REPO_WIDE_CONFIG.some((pattern) => pattern.test(file.path)),
  );
  if (repoWide !== undefined) {
    return { mode: "full", reason: `${repoWide.path} changed` };
  }
  const present = files
    .filter((file) => !file.isDeleted)
    .map((file) => file.path);
  const typeProjects = new Set(files.flatMap((file) => projectsFor(file.path)));
  return {
    mode: "targeted",
    formatFiles: present,
    lintFiles: present.filter((path) => LINTABLE.test(path)),
    typeProjects: [...typeProjects],
    testFiles: present.filter(
      (path) =>
        LINTABLE.test(path) &&
        VITEST_ROOTS.some((root) => path.startsWith(root)),
    ),
  };
}

/**
 * @param {string} path
 * @returns {readonly string[]}
 */
function projectsFor(path) {
  const match = PROJECTS_BY_PREFIX.find(([prefix]) => path.startsWith(prefix));
  return match === undefined ? [] : match[1];
}
