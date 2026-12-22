import styles from "./approvals.module.css";
import { diffRows } from "./diff-rows";
import { visible } from "./visible";

const SIGNS = { same: " ", added: "+", removed: "-" } as const;

/** A unified line diff, whole and as plain text (S25). */
export function DiffView(props: {
  readonly before: string;
  readonly after: string;
  /** Absent: the lines are not numbered, as their place in the file is unknown. */
  readonly firstLine: number | undefined;
}) {
  const rows = diffRows(props.before, props.after, props.firstLine);
  const isNumbered = props.firstLine !== undefined;
  return (
    <>
      <table className={styles["diff"]}>
        <tbody>
          {rows.map((row, index) => (
            // The rows of one diff never move, so the position is the identity.
            <tr key={index} className={styles[row.kind]}>
              <td>{isNumbered ? row.oldLine : ""}</td>
              <td>{isNumbered ? row.newLine : ""}</td>
              <td>{SIGNS[row.kind]}</td>
              <td>{visible(row.text)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {props.before !== props.after &&
        rows.every((row) => row.kind === "same") && (
          <p className={styles["note"]}>Only line endings change.</p>
        )}
    </>
  );
}
