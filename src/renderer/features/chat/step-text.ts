import { diffRows } from "../approvals/diff-rows";

type Input = Readonly<Record<string, unknown>>;

interface Kind {
  readonly now: string;
  readonly past: string;
  /** The input field that says what it works on. */
  readonly field?: string;
  /** For a folded run: "ran 3 commands". */
  readonly one: string;
  readonly many: (count: number) => string;
}

const counted = (verb: string, noun: string) => ({
  one: `${verb} a ${noun}`,
  many: (count: number) => `${verb} ${String(count)} ${noun}s`,
});
const command: Kind = {
  now: "Running",
  past: "Ran",
  field: "command",
  ...counted("ran", "command"),
};
const search: Kind = {
  now: "Searching for",
  past: "Searched for",
  field: "pattern",
  one: "searched the files",
  many: () => "searched the files",
};
const edit: Kind = {
  now: "Editing",
  past: "Edited",
  field: "file_path",
  ...counted("edited", "file"),
};
const agent: Kind = {
  now: "Agent at work:",
  past: "Agent finished:",
  field: "description",
  one: "used an agent",
  many: (count) => `used ${String(count)} agents`,
};

const KINDS: Readonly<Record<string, Kind>> = {
  Bash: command,
  PowerShell: command,
  Read: {
    now: "Reading",
    past: "Read",
    field: "file_path",
    ...counted("read", "file"),
  },
  Write: {
    now: "Writing",
    past: "Wrote",
    field: "file_path",
    ...counted("wrote", "file"),
  },
  Edit: edit,
  Grep: search,
  Glob: search,
  WebFetch: {
    now: "Reading",
    past: "Read",
    field: "url",
    ...counted("read", "web page"),
  },
  WebSearch: {
    now: "Searching the web for",
    past: "Searched the web for",
    field: "query",
    one: "searched the web",
    many: () => "searched the web",
  },
  Task: agent,
  Agent: agent,
};

const kindOf = (toolName: string): Kind | undefined =>
  Object.hasOwn(KINDS, toolName) ? KINDS[toolName] : undefined;

/** `mcp__docs__find_page` is the tool "find page" of "docs". */
function nameOf(toolName: string): string {
  const [, server, tool] = /^mcp__(.+?)__(.+)$/.exec(toolName) ?? [];
  return server === undefined || tool === undefined
    ? toolName
    : `${tool.replaceAll("_", " ")} (${server.replaceAll("_", " ")})`;
}

const text = (value: unknown) => (typeof value === "string" ? value : "");

function workedOn(kind: Kind, input: Input): string {
  const value = text(input[kind.field ?? ""]);
  // A file is known by its name; the whole path is inside the row.
  if (kind.field === "file_path") {
    // An attached file is stored with an id in front, which says nothing.
    return (value.split(/[\\/]/).at(-1) ?? "").replace(/^[0-9a-f-]{36}-/, "");
  }
  if (kind !== command) return value.split("\n")[0] ?? "";
  // Claude's own words for it, or the part after going to the folder.
  const described = text(input["description"]);
  const own = value.replace(/^cd ("[^"\n]*"|[^\s"&]+) && /, "");
  return (described === "" ? own : described).split("\n")[0] ?? "";
}

/** The row of one step (F3): what Claude does and what it does it to. */
export function stepText(
  toolName: string,
  input: Input,
  isRunning: boolean,
): { readonly verb: string; readonly object: string } {
  const kind = kindOf(toolName);
  return kind === undefined
    ? { verb: isRunning ? "Using" : "Used", object: nameOf(toolName) }
    : {
        verb: isRunning ? kind.now : kind.past,
        object: workedOn(kind, input),
      };
}

/** Lines added and removed by an Edit; nothing for any other tool. */
export function lineCounts(
  toolName: string,
  input: Input,
): { readonly added: number; readonly removed: number } | undefined {
  const { old_string: before, new_string: after } = input;
  if (
    toolName !== "Edit" ||
    typeof before !== "string" ||
    typeof after !== "string"
  ) {
    return undefined;
  }
  const rows = diffRows(before, after);
  const count = (kind: string) =>
    rows.filter((row) => row.kind === kind).length;
  return { added: count("added"), removed: count("removed") };
}

/** One line for a run of steps: "Ran 2 commands, edited a file". */
export function runText(
  steps: readonly { readonly toolName: string; readonly input: Input }[],
): string {
  const seen = new Map<
    string,
    { kind: Kind | undefined; what: Set<unknown> }
  >();
  for (const { toolName, input } of steps) {
    const kind = kindOf(toolName);
    const key = kind?.one ?? "";
    const entry = seen.get(key) ?? { kind, what: new Set() };
    // The same file edited twice is one file; every command counts.
    const path = input["file_path"];
    entry.what.add(typeof path === "string" ? path : {});
    seen.set(key, entry);
  }
  const said = [...seen.values()]
    .map(({ kind, what: { size } }) => {
      if (kind === undefined) {
        return size === 1 ? "used a tool" : `used ${String(size)} tools`;
      }
      return size === 1 ? kind.one : kind.many(size);
    })
    .join(", ");
  return said.charAt(0).toUpperCase() + said.slice(1);
}
