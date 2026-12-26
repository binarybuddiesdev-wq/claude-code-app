// @ts-check
// Finds documents and skills that no longer match the repository (CLAUDE.md rule 15).
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

/**
 * @typedef {object} Repository
 * @property {Readonly<Record<string, string>>} documents text by path
 * @property {readonly string[]} skills folder names in .claude/skills
 * @property {string} tests the text of every test but those of these scripts
 * @property {(path: string) => boolean} exists also for the end of a path, "stores/queue.ts",
 * and for a path git leaves out, which other checkouts do not have
 */

/** @param {string} text @param {RegExp} pattern the first group is kept */
const all = (text, pattern) =>
  [...text.matchAll(pattern)].map((match) => match[1] ?? "");

/**
 * One line per thing that is out of date.
 * @param {Repository} repository
 * @returns {string[]}
 */
export function staleDocs({ documents, skills, tests, exists }) {
  /** @param {string} path */
  const read = (path) => documents[path] ?? "";
  const rules = read("CLAUDE.md");
  const listed = all(rules, /\| `([a-z-]+)`(?= \(| \|)/g);
  const tested = read("docs/TEST-MAP.md");

  return [
    ...Object.entries(documents).flatMap(([name, text]) => [
      ...all(
        text,
        /`((?:src|tests|scripts|docs|build|\.claude)\/[\w./-]+|[\w./-]+\/[\w.-]+\.(?:tsx?|mjs|css|md))`/g,
      )
        // `phase-N.md` stands for any phase.
        .filter((path) => !path.includes("-N.") && !exists(path))
        .map((path) => `${name}: ${path} does not exist`),
    ]),
    ...all(read("docs/01-SPEC.md"), /^### (F\d+) /gm)
      .filter((feature) => !new RegExp(`\\b${feature}\\b`).test(tested))
      .map((feature) => `docs/TEST-MAP.md: no row for ${feature}`),
    ...all(tested, /^\|([^|]*)\| none yet/gm)
      .flatMap((cell) => all(cell, /\b(F\d+)\b/g))
      .filter((feature) => new RegExp(`\\b${feature}\\b`).test(tests))
      .map(
        (feature) =>
          `docs/TEST-MAP.md: ${feature} says none yet, but a test names it`,
      ),
    ...Object.entries(documents).flatMap(([name, text]) =>
      all(text, /`([\w./-]+\.(?:tsx?|mjs|css|json|yml):\d+)`/g).map(
        (place) => `${name}: remove the line number from ${place}`,
      ),
    ),
    ...skills
      .filter((skill) => !listed.includes(skill))
      .map((skill) => `CLAUDE.md: the skill ${skill} is not in the table`),
    ...listed
      .filter((skill) => !skills.includes(skill))
      .map((skill) => `CLAUDE.md: there is no skill ${skill}`),
  ];
}

/**
 * Whether the repository's .gitignore leaves the path out, there or not. Rules of one
 * machine do not count: CI has none of them.
 * @param {string} path
 */
const isIgnored = (path) =>
  spawnSync("git", ["check-ignore", "--verbose", "--", path], {
    encoding: "utf8",
  }).stdout.startsWith(".gitignore:");

/**
 * The living documents. Hand-off notes of past phases and the changelog are history.
 * @returns {Repository}
 */
export function readRepository() {
  const skills = readdirSync(".claude/skills");
  const paths = [
    "CLAUDE.md",
    "README.md",
    "CONTRIBUTING.md",
    ...readdirSync("docs")
      .filter((name) => name.endsWith(".md"))
      .map((name) => `docs/${name}`),
    ...skills.map((name) => `.claude/skills/${name}/SKILL.md`),
  ];
  const files = execFileSync(
    "git",
    ["ls-files", "--cached", "--others", "--exclude-standard"],
    { encoding: "utf8" },
  )
    .split("\n")
    .filter((path) => existsSync(path));
  return {
    documents: Object.fromEntries(
      paths.map((path) => [path, readFileSync(path, "utf8")]),
    ),
    skills,
    tests: files
      .filter(
        (path) =>
          path.startsWith("tests/") && !path.startsWith("tests/unit/scripts/"),
      )
      .map((path) => readFileSync(path, "utf8"))
      .join("\n"),
    exists: (path) =>
      existsSync(path) ||
      files.some((file) => file.endsWith(`/${path}`)) ||
      isIgnored(path),
  };
}

const entry = process.argv[1];
if (entry !== undefined && import.meta.url === pathToFileURL(entry).href) {
  const problems = staleDocs(readRepository());
  for (const problem of problems) process.stdout.write(`${problem}\n`);
  if (problems.length > 0) process.exitCode = 1;
}
