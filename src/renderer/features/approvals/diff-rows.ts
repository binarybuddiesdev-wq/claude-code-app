import { diffLines } from "diff";

export interface DiffRow {
  readonly kind: "same" | "added" | "removed";
  readonly text: string;
  readonly oldLine?: number;
  readonly newLine?: number;
}

const normal = (text: string) => text.replaceAll("\r\n", "\n");

/** One row per line, numbered on each side from `firstLine`. */
export function diffRows(
  before: string,
  after: string,
  firstLine = 1,
): readonly DiffRow[] {
  let oldLine = firstLine;
  let newLine = firstLine;
  const changes = diffLines(normal(before), normal(after), {
    ignoreNewlineAtEof: true,
  });
  return changes.flatMap((change) =>
    change.value
      .replace(/\n$/, "")
      .split("\n")
      .map((text): DiffRow => {
        if (change.added) return { kind: "added", text, newLine: newLine++ };
        if (change.removed) {
          return { kind: "removed", text, oldLine: oldLine++ };
        }
        return { kind: "same", text, oldLine: oldLine++, newLine: newLine++ };
      }),
  );
}
