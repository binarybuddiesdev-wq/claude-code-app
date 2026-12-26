import { useState } from "react";
import { DiffView } from "../approvals/DiffView";
import styles from "./chat.module.css";

/** More lines than this wait behind "Show all" (05 §6). */
const LINES = 200;

/** What one Edit or Write changed, as a diff. */
export function ChangeView(props: {
  readonly path: string;
  readonly before: string;
  readonly after: string;
  readonly firstLine: number | undefined;
}) {
  const [isWhole, setWhole] = useState(false);
  const after = props.after.split("\n");
  const isCut = !isWhole && after.length > LINES;
  return (
    <>
      <DiffView
        {...props}
        after={isCut ? after.slice(0, LINES).join("\n") : props.after}
      />
      {isCut && (
        <button
          type="button"
          className={styles["showAll"]}
          onClick={() => {
            setWhole(true);
          }}
        >
          Show all {after.length} lines
        </button>
      )}
    </>
  );
}
