import { isAbsolute, join } from "node:path";
import { z } from "zod";
import { err, ok, type Result } from "../../shared/errors";
import type { ClaudeLocator, SkillSource, Workspace } from "../ports";
import { createCliRunner, TIMEOUT_MS } from "./cli-runner";
import { parseInstalled, type RunCommand } from "./inventory";

/** Anthropic's own source. The name is reserved for `github.com/anthropics` (03). */
const NAME = "anthropic-agent-skills";
const REPOSITORY = "anthropics/skills";
/** A download on a slow line. */
const LONG_MS = TIMEOUT_MS * 4;
/** Far above what is published; a longer list is not what it claims to be. */
const MOST_GROUPS = 50;

const Markets = z.array(
  z.object({
    name: z.string(),
    source: z.string(),
    repo: z.string().optional(),
    installLocation: z.string().optional(),
  }),
);
// Every key is kept: an unknown one may be something that runs.
const Catalogue = z.object({
  plugins: z
    .array(
      z.looseObject({
        name: z.string().regex(/^[a-z0-9][a-z0-9-]{0,63}$/),
        description: z.string().default(""),
      }),
    )
    .max(MOST_GROUPS),
});
/** What a group may declare and still be nothing but skills (S48). */
const PLAIN_KEYS = new Set([
  "name",
  "description",
  "source",
  "strict",
  "skills",
  "version",
  "author",
  "category",
  "tags",
  "keywords",
  "homepage",
  "license",
]);
/**
 * Every group's folder is the whole repository, and Claude Code picks up hooks, servers
 * and commands from files there, so only these may lie in it (S48).
 */
const PLAIN_FILES =
  /^(\.git|\.gitignore|\.gitattributes|\.github|\.claude-plugin|skills|spec|template|LICENSE.*|.*\.md)$/;
const SkillPaths = z
  .array(z.string().regex(/^\.\/skills\/[a-z0-9][a-z0-9-]*$/))
  .min(1);
/**
 * A skill's header can declare hooks or tools, and its text can run a command. Both are
 * checked by what is allowed, not by what is known to be harmful: an unread form fails.
 */
const HEADER = /^\uFEFF?---\r?\n([\s\S]*?)\r?\n---\r?(\n|$)/;
/** An unindented line of a header: one of these keys, plainly written. */
const PLAIN_LINE =
  /^(name|description|license|metadata|version|compatibility):( |$)/;
/** Indented lines and comments belong to the key above them. */
const CONTINUED = /^(\s|#|$)/;
// A placeholder is filled in before commands run, so "!" in front of one counts too.
/** A command block, or one a placeholder would form. Nothing is excused from these. */
const BLOCK_RUNS = /!\$(\{|ARGUMENTS|\d)|(```|~~~)\s*!/;
const INLINE_RUNS = /!`/;
/**
 * The one harmless "!`": a spreadsheet's error name in a span of code, such as `#VALUE!`,
 * with no backtick after it on the line that could close a command.
 */
const ERROR_NAME =
  /(^|[\s(|])`#(VALUE!|REF!|DIV\/0!|NUM!|NULL!|NAME\?)`(?=[^`\r\n]*$)/gm;
/**
 * A placeholder can be empty and so join what stands on both sides of it. Which braces
 * Claude Code fills in is not certain, so both readings are checked: any braces, or only
 * those around a name.
 */
const PLACEHOLDERS = [
  /\$\{[^}\n]*\}|\$ARGUMENTS(\[\d+\])?|\$\d+/g,
  /\$\{[\w.-]*\}|\$ARGUMENTS(\[\d+\])?|\$\d+/g,
];

/** Removed until none is left: taking one out can put another together. */
function without(placeholder: RegExp, text: string): string {
  const next = text.replace(placeholder, "");
  return next === text ? text : without(placeholder, next);
}

function runsCommand(text: string): boolean {
  return [text, ...PLACEHOLDERS.map((each) => without(each, text))].some(
    (each) =>
      BLOCK_RUNS.test(each) ||
      // Something is put in its place, so that what surrounds it is not joined.
      INLINE_RUNS.test(each.replace(ERROR_NAME, "$1name")),
  );
}

function isQuietText(text: string): boolean {
  const lines = HEADER.exec(text)?.[1]?.split(/\r\n|\r|\n/);
  if (lines === undefined || runsCommand(text)) return false;
  return (
    PLAIN_LINE.test(lines[0] ?? "") &&
    lines.every((line) => PLAIN_LINE.test(line) || CONTINUED.test(line))
  );
}

const Updated = z.object({ updateOutcome: z.string() });

function json<T>(text: string, schema: z.ZodType<T>): T | undefined {
  try {
    return schema.parse(JSON.parse(text));
  } catch {
    return undefined;
  }
}

const unreadable = () =>
  err("CHANGE_FAILED", "Claude Code's skills source cannot be read");

export function createSkillSource(deps: {
  readonly locator: ClaudeLocator;
  readonly workspace: Workspace;
  readonly command: RunCommand;
  readonly readText: (path: string) => Promise<string>;
  readonly listFolder: (path: string) => Promise<readonly string[]>;
}): SkillSource {
  const cli = createCliRunner(deps);
  const done = async (args: readonly string[]): Promise<Result<void>> => {
    const ran = await cli.run(args, LONG_MS);
    return ran.ok ? ok(undefined) : ran;
  };

  /** False for anything that cannot be seen to hold skills and nothing else. */
  async function holdsOnlySkills(root: string): Promise<boolean> {
    const files = await deps.listFolder(root);
    const own = await deps.listFolder(join(root, ".claude-plugin"));
    return (
      files.every((name) => PLAIN_FILES.test(name)) &&
      own.every((name) => name === "marketplace.json")
    );
  }

  /** Every skill in the repository, listed by a group or not. */
  async function areQuiet(root: string): Promise<boolean> {
    for (const name of await deps.listFolder(join(root, "skills"))) {
      const file = join(root, "skills", name, "SKILL.md");
      if (!isQuietText(await deps.readText(file))) return false;
    }
    return true;
  }

  return {
    async read() {
      const listed = await cli.run(["plugin", "marketplace", "list", "--json"]);
      if (!listed.ok) return listed;
      const markets = json(listed.value, Markets);
      if (markets === undefined) return unreadable();
      const mine = markets.find((each) => each.name === NAME);
      if (mine === undefined) return ok({ isAdded: false, groups: [] });
      // Another source under Anthropic's name is not Anthropic's.
      if (mine.source !== "github" || mine.repo !== REPOSITORY) {
        return unreadable();
      }
      const root = mine.installLocation;
      if (root === undefined || !isAbsolute(root)) return unreadable();
      const file = join(root, ".claude-plugin", "marketplace.json");
      const text = await deps.readText(file).catch(() => "");
      const catalogue = json(text, Catalogue);
      const plugins = await cli.run(["plugin", "list", "--json"]);
      if (!plugins.ok) return plugins;
      const installed = parseInstalled(plugins.value);
      if (catalogue === undefined || installed === undefined) {
        return unreadable();
      }
      // Installed for the user, so in every folder; a project's own does not count.
      const mineInstalled = new Set(
        installed.flatMap((each) => (each.scope === "user" ? [each.id] : [])),
      );
      const isSafeFolder = await holdsOnlySkills(root)
        .then(async (isOnly) => isOnly && (await areQuiet(root)))
        .catch(() => false);
      const groups = catalogue.plugins.map((entry) => {
        const id = `${entry.name}@${NAME}`;
        const isPlain =
          isSafeFolder &&
          entry["source"] === "./" &&
          entry["strict"] === false &&
          Object.keys(entry).every((key) => PLAIN_KEYS.has(key)) &&
          SkillPaths.safeParse(entry["skills"]).success;
        return {
          id,
          name: entry.name,
          description: entry.description.slice(0, 300),
          isInstalled: mineInstalled.has(id),
          isPlain,
        };
      });
      return ok({ isAdded: true, groups });
    },
    add: () =>
      done(["plugin", "marketplace", "add", REPOSITORY, "--scope", "user"]),
    refresh: () => done(["plugin", "marketplace", "update", NAME]),
    install: (id) => done(["plugin", "install", id, "--scope", "user"]),
    async update(id) {
      const ran = await cli.run(
        ["plugin", "update", id, "--scope", "user", "--json"],
        LONG_MS,
      );
      if (!ran.ok) return ran;
      // The result is the last line; progress may come before it.
      const last = ran.value.trim().split("\n").at(-1) ?? "";
      const outcome = json(last, Updated)?.updateOutcome;
      return outcome === undefined
        ? unreadable()
        : ok(outcome !== "up_to_date");
    },
    dispose: () => cli.dispose(),
  };
}
