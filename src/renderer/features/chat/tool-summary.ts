const FIELDS: Readonly<Record<string, string>> = {
  Bash: "command",
  PowerShell: "command",
  Read: "file_path",
  Write: "file_path",
  Edit: "file_path",
  Grep: "pattern",
  Glob: "pattern",
  WebFetch: "url",
  WebSearch: "query",
};

/** One line saying what a tool works on; empty when there is nothing short to say. */
export function toolSummary(
  toolName: string,
  input: Readonly<Record<string, unknown>>,
): string {
  const field = Object.hasOwn(FIELDS, toolName) ? FIELDS[toolName] : undefined;
  const value = field === undefined ? undefined : input[field];
  if (typeof value !== "string") return "";
  // A file is known by its name; the whole path is inside the row.
  const shown =
    field === "file_path" ? (value.split(/[\\/]/).at(-1) ?? "") : value;
  return shown.split("\n")[0] ?? "";
}
