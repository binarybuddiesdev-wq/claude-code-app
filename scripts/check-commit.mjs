// @ts-check
// Run by the git hooks in .githooks: refuses a commit or push that leaves documents behind
// (CLAUDE.md rule 15) or holds code with no security review (rule 16).
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { readRepository, staleDocs } from "./check-docs.mjs";

const CODE =
  /^(?:src\/|scripts\/|\.githooks\/|package\.json$|pnpm-(?:lock|workspace)\.yaml$|tsconfig[^/]*\.json$|\.npmrc$|electron-builder\.yml$|[^/]+\.config\.(?:ts|mjs)$)/;
/** Past hand-off notes and the changelog are history, so they describe nothing current. */
const HISTORY = /^(?:CHANGELOG\.md$|docs\/handoff\/)/;
const STATED = /^Docs-checked: \S.{9,}$/m;
const REVIEWED = /^Security-reviewed: \S.{9,}$/m;

/**
 * The code files of a commit that changes no document and states no reason.
 * @param {readonly string[]} files
 * @param {string} message
 * @returns {string[]}
 */
export function unexplainedCode(files, message) {
  const isDocumented = files.some(
    (file) => file.endsWith(".md") && !HISTORY.test(file),
  );
  if (isDocumented || STATED.test(message)) return [];
  return files.filter((file) => CODE.test(file));
}

/**
 * The code files of a commit whose message records no security review.
 * @param {readonly string[]} files
 * @param {string} message
 * @returns {string[]}
 */
export function unreviewedCode(files, message) {
  return REVIEWED.test(message) ? [] : files.filter((file) => CODE.test(file));
}

/**
 * The `git rev-list` arguments for one line a pre-push hook is given; undefined when a
 * branch is being deleted.
 * @param {string} local
 * @param {string} remote
 * @returns {string[] | undefined}
 */
export function pushedRange(local, remote) {
  const isNone = /** @param {string} sha */ (sha) => /^0+$/.test(sha);
  if (isNone(local)) return undefined;
  return isNone(remote)
    ? [local, "--not", "--remotes"]
    : [`${remote}..${local}`];
}

/** @param {readonly string[]} args */
const git = (...args) =>
  // Unquoted, so a name with other letters still matches its folder.
  execFileSync("git", ["-c", "core.quotepath=false", ...args], {
    encoding: "utf8",
  });
/** @param {string} output */
const lines = (output) => output.split("\n").filter((line) => line !== "");

/** @param {string} name @param {readonly string[]} files */
const explain = (name, files) =>
  `${name}: ${files.join(", ")} changed but no document did. Update what describes it, ` +
  "or add a line to the message: Docs-checked: <why nothing needs to change>";

/** @param {string} name @param {readonly string[]} files */
const demandReview = (name, files) =>
  `${name}: ${files.join(", ")} changed with no security review. Follow the ` +
  "commit-security-review skill, then add: Security-reviewed: <who looked, what they found>";

/** @param {string} name @param {readonly string[]} files @param {string} message */
function judge(name, files, message) {
  const undocumented = unexplainedCode(files, message);
  const unreviewed = unreviewedCode(files, message);
  return [
    ...(undocumented.length === 0 ? [] : [explain(name, undocumented)]),
    ...(unreviewed.length === 0 ? [] : [demandReview(name, unreviewed)]),
  ];
}

/** @param {string} messageFile */
function checkCommit(messageFile) {
  const files = lines(git("diff", "--cached", "--name-only", "--no-renames"));
  return judge("this commit", files, readFileSync(messageFile, "utf8"));
}

function checkPush() {
  const unsaved = lines(git("status", "--porcelain", "--", "*.md")).map(
    (line) => `uncommitted document: ${line.slice(3)}`,
  );
  const commits = lines(readFileSync(0, "utf8")).flatMap((line) => {
    const [, local = "", , remote = ""] = line.split(" ");
    const range = pushedRange(local, remote);
    return range === undefined ? [] : lines(git("rev-list", ...range));
  });
  const unfit = commits.flatMap((commit) =>
    judge(
      commit.slice(0, 7),
      lines(
        git(
          "diff-tree",
          "--root",
          "--no-commit-id",
          // For a merge, only what was changed while merging.
          "--cc",
          "--name-only",
          "-r",
          commit,
        ),
      ),
      git("log", "-1", "--format=%B", commit),
    ),
  );
  return [...staleDocs(readRepository()), ...unsaved, ...unfit];
}

const entry = process.argv[1];
if (entry !== undefined && import.meta.url === pathToFileURL(entry).href) {
  const [, , mode, messageFile = ""] = process.argv;
  const problems = mode === "push" ? checkPush() : checkCommit(messageFile);
  for (const problem of problems) process.stderr.write(`${problem}\n`);
  if (problems.length > 0) process.exitCode = 1;
}
