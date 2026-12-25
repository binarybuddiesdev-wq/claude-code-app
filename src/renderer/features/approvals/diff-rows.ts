import { diffLines, diffWordsWithSpace } from "diff";
import type { Range } from "../../ui/highlighted-lines";
import { visible } from "./visible";

export interface DiffRow {
  readonly kind: "same" | "added" | "removed";
  readonly text: string;
  readonly oldLine?: number;
  readonly newLine?: number;
  /** The words that differ from the other form of this line, in its shown text. */
  readonly marks?: readonly Range[];
}

const normal = (text: string) => text.replaceAll("\r\n", "\n");

/** Less in common than this and the line was replaced, not changed. */
const ALIKE = 0.4;
/**
 * Comparing words grows with the square of the length and runs while the window draws.
 * So a long line gets no word marks, one change compares only so much text, and it all
 * ends by a deadline. Lengths are as shown: a hidden character is shown as several.
 */
const MARKED_LINE = 1000;
const MARKED_TOTAL = 20_000;
const MARKED_MS = 250;
/** Past this the two sides are simply shown as replaced. */
const LINE_DIFF_MS = 1000;

/** Where each of two forms of a line differs; both are the text as shown. */
function wordMarks(
  a: string,
  b: string,
  timeout: number,
): readonly [readonly Range[], readonly Range[]] | undefined {
  const old: Range[] = [];
  const now: Range[] = [];
  let oldAt = 0;
  let newAt = 0;
  let shared = 0;
  const changes = diffWordsWithSpace(a, b, { timeout });
  if (changes === undefined) return undefined;
  for (const { value, added, removed } of changes) {
    if (added) now.push([newAt, newAt + value.length]);
    else if (removed) old.push([oldAt, oldAt + value.length]);
    else shared += value.trim().length;
    if (!removed) newAt += value.length;
    if (!added) oldAt += value.length;
  }
  return shared < ALIKE * Math.max(a.trim().length, b.trim().length)
    ? undefined
    : [old, now];
}

/** Marks each removed line and the added line that took its place. */
function withMarks(rows: readonly DiffRow[]): readonly DiffRow[] {
  const result = [...rows];
  let budget = MARKED_TOTAL;
  const deadline = performance.now() + MARKED_MS;
  let start = 0;
  while (start < rows.length) {
    let middle = start;
    while (rows[middle]?.kind === "removed") middle += 1;
    let end = middle;
    while (rows[end]?.kind === "added") end += 1;
    const pairs = Math.min(middle - start, end - middle);
    for (let n = 0; n < pairs; n += 1) {
      const old = rows[start + n];
      const now = rows[middle + n];
      if (old === undefined || now === undefined) continue;
      const [a, b] = [visible(old.text), visible(now.text)];
      const longest = Math.max(a.length, b.length);
      const left = deadline - performance.now();
      if (longest > MARKED_LINE || longest > budget || left <= 0) continue;
      budget -= longest;
      const marks = wordMarks(a, b, left);
      if (marks === undefined) continue;
      result[start + n] = { ...old, marks: marks[0] };
      result[middle + n] = { ...now, marks: marks[1] };
    }
    start = end === start ? start + 1 : end;
  }
  return result;
}

/** One row per line, numbered on each side from `firstLine`. */
export function diffRows(
  before: string,
  after: string,
  firstLine = 1,
  isMarked = true,
): readonly DiffRow[] {
  let oldLine = firstLine;
  let newLine = firstLine;
  const [from, to] = [normal(before), normal(after)];
  const changes = diffLines(from, to, {
    ignoreNewlineAtEof: true,
    timeout: LINE_DIFF_MS,
  }) ?? [
    { value: from, added: false, removed: true },
    { value: to, added: true, removed: false },
  ];
  const rows = changes.flatMap((change) =>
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
  return isMarked ? withMarks(rows) : rows;
}
