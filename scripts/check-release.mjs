// @ts-check
// Refuses a release whose tag, version and changelog disagree, and prints its notes.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const VERSION = /^\d+\.\d+\.\d+$/;

/**
 * The entries under a version's heading in CHANGELOG.md, "" when there are none.
 * @param {string} changelog
 * @param {string} version
 * @returns {string}
 */
export function notesFor(changelog, version) {
  const lines = changelog.split(/\r?\n/);
  const start = lines.findIndex((line) => line.startsWith(`## [${version}]`));
  if (start === -1) return "";
  const rest = lines.slice(start + 1);
  const end = rest.findIndex((line) => line.startsWith("## "));
  return rest
    .slice(0, end === -1 ? rest.length : end)
    .join("\n")
    .trim();
}

/**
 * @param {{ readonly tag: string; readonly version: string; readonly changelog: string }} release
 * @returns {string[]}
 */
export function releaseProblems({ tag, version, changelog }) {
  const problems = [];
  if (tag !== `v${version}`) {
    problems.push(
      `the tag ${tag} is not v${version}, the version in package.json`,
    );
  }
  if (!VERSION.test(version) || version === "0.0.0") {
    problems.push(`${version} is not a version to release`);
  } else if (notesFor(changelog, version) === "") {
    problems.push(`CHANGELOG.md has nothing under [${version}]`);
  }
  return problems;
}

function main() {
  /** @type {unknown} */
  const manifest = JSON.parse(readFileSync("package.json", "utf8"));
  const version =
    typeof manifest === "object" && manifest !== null && "version" in manifest
      ? String(manifest.version)
      : "";
  const changelog = readFileSync("CHANGELOG.md", "utf8");
  const tag = process.argv[2] ?? "";
  const problems = releaseProblems({ tag, version, changelog });
  if (problems.length > 0) {
    process.stderr.write(`${problems.join("\n")}\n`);
    process.exitCode = 1;
    return;
  }
  process.stdout.write(`${notesFor(changelog, version)}\n`);
}

const entry = process.argv[1];
if (entry !== undefined && import.meta.url === pathToFileURL(entry).href) {
  main();
}
