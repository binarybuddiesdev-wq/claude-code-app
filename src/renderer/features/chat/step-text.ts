import { diffRows } from "../approvals/diff-rows";
import { visible } from "../approvals/visible";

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
  AskUserQuestion: {
    now: "Asking",
    past: "Asked",
    field: "question",
    one: "asked a question",
    many: (count) => `asked ${String(count)} questions`,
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

type Counts = { readonly added: number; readonly removed: number };

// The list of messages is drawn again with each streamed word; one diff per step will do.
const countsOf = new WeakMap<Input, Counts>();

/** The two sides of what an Edit or a Write changes; nothing for any other tool. */
export function changeOf(toolName: string, input: Input) {
  const { old_string: before, new_string: after, content } = input;
  if (toolName === "Write" && typeof content === "string") {
    return { before: "", after: content };
  }
  return toolName === "Edit" &&
    typeof before === "string" &&
    typeof after === "string"
    ? { before, after }
    : undefined;
}

/** Lines an Edit adds and removes, or a Write writes; nothing for any other tool. */
export function lineCounts(toolName: string, input: Input): Counts | undefined {
  const { old_string: before, new_string: after, content } = input;
  if (toolName === "Write" && typeof content === "string") {
    const lines = content.replace(/\n$/, "");
    return { added: lines === "" ? 0 : lines.split("\n").length, removed: 0 };
  }
  if (
    toolName !== "Edit" ||
    typeof before !== "string" ||
    typeof after !== "string"
  ) {
    return undefined;
  }
  const known = countsOf.get(input);
  if (known !== undefined) return known;
  const rows = diffRows(before, after, 1, false);
  const count = (kind: string) =>
    rows.filter((row) => row.kind === kind).length;
  const counts = { added: count("added"), removed: count("removed") };
  countsOf.set(input, counts);
  return counts;
}

/** One line for a run of steps: "Ran 2 commands, edited greet.ts". */
export function runText(
  steps: readonly { readonly toolName: string; readonly input: Input }[],
): string {
  const seen = new Map<
    string,
    { kind: Kind | undefined; what: Set<unknown>; input: Input }
  >();
  for (const { toolName, input } of steps) {
    const kind = kindOf(toolName);
    const key = kind?.one ?? "";
    const entry = seen.get(key) ?? { kind, what: new Set(), input };
    // The same file edited twice is one file; every command counts.
    const path = input["file_path"];
    entry.what.add(typeof path === "string" ? path : {});
    seen.set(key, entry);
  }
  const said = [...seen.values()]
    .map(({ kind, what: { size }, input }) => {
      if (kind === undefined) {
        return size === 1 ? "used a tool" : `used ${String(size)} tools`;
      }
      if (size > 1) return kind.many(size);
      // One file is named; "a file" would say nothing.
      const name =
        kind.field === "file_path" ? visible(workedOn(kind, input)) : "";
      return name === "" ? kind.one : `${kind.past.toLowerCase()} ${name}`;
    })
    .join(", ");
  return said.charAt(0).toUpperCase() + said.slice(1);
}
