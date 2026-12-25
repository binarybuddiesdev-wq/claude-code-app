import { useMemo } from "react";
import { CodeText } from "../../ui/CodeText";
import { languageOf } from "../../ui/highlight";
import { linesOf, marked } from "../../ui/highlighted-lines";
import { useHighlighted } from "../../ui/use-highlighted";
import styles from "./diff.module.css";
import { diffRows, type DiffRow } from "./diff-rows";
import { visible } from "./visible";

const SPOKEN = { same: "", added: "added", removed: "removed" } as const;

/** One side, highlighted as a whole so that a comment may run over lines. */
function useLines(text: string, path: string): readonly string[] | undefined {
  const shown = useMemo(() => visible(text), [text]);
  const html = useHighlighted(shown, languageOf(path));
  return useMemo(
    () => (html === undefined ? undefined : linesOf(html)),
    [html],
  );
}

/** The changed rows and those near them; undefined stands for the ones left out. */
function near(
  rows: readonly DiffRow[],
  context: number | undefined,
): readonly (DiffRow | undefined)[] {
  if (context === undefined) return rows;
  const changed = rows.flatMap((row, at) => (row.kind === "same" ? [] : [at]));
  // Nothing changed: there is nothing to be near, so all of it stays.
  if (changed.length === 0) return rows;
  const kept = new Set(
    changed.flatMap((at) =>
      Array.from({ length: 2 * context + 1 }, (_, n) => at - context + n),
    ),
  );
  const isNear = (at: number) => kept.has(at);
  return rows.flatMap((row, at) => {
    if (isNear(at)) return [row];
    return at === 0 || isNear(at - 1) ? [undefined] : [];
  });
}

/** A line diff, whole and as text with colours (S25, 05 §5). */
export function DiffView(props: {
  readonly path: string;
  readonly before: string;
  readonly after: string;
  /** Absent: the lines are not numbered, as their place in the file is unknown. */
  readonly firstLine: number | undefined;
  /** Only this many unchanged lines are kept around each change. */
  readonly context?: number;
}) {
  const { before, after, firstLine } = props;
  const rows = useMemo(
    () => diffRows(before, after, firstLine),
    [before, after, firstLine],
  );
  const shown = useMemo(() => near(rows, props.context), [rows, props.context]);
  const old = useLines(before, props.path);
  const now = useLines(after, props.path);
  const start = firstLine ?? 1;

  // Kept, so that typing a note on the card does not draw every line again.
  const cells = useMemo(
    () =>
      shown.map((row) => {
        if (row === undefined) return undefined;
        const line =
          row.newLine === undefined
            ? old?.[(row.oldLine ?? start) - start]
            : now?.[row.newLine - start];
        return (
          <CodeText
            html={
              line === undefined ? undefined : marked(line, row.marks ?? [])
            }
            text={visible(row.text)}
            marks={row.marks}
          />
        );
      }),
    [shown, old, now, start],
  );

  return (
    <div className={`${styles["box"] ?? ""} syntax`}>
      <table className={styles["diff"]}>
        <tbody>
          {shown.map((row, index) =>
            row === undefined ? (
              <tr key={index} className={styles["gap"]}>
                <td />
                <td colSpan={2}>⋯</td>
              </tr>
            ) : (
              // The rows of one diff never move, so the position is the identity.
              <tr key={index} className={styles[row.kind]}>
                <td>
                  <span className="spoken">{SPOKEN[row.kind]}</span>
                </td>
                <td>
                  {firstLine === undefined ? "" : (row.newLine ?? row.oldLine)}
                </td>
                <td>{cells[index]}</td>
              </tr>
            ),
          )}
        </tbody>
      </table>
      {before !== after && rows.every((row) => row.kind === "same") && (
        <p className={styles["note"]}>Only line endings change.</p>
      )}
    </div>
  );
}
