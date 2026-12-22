import type { ReactNode } from "react";
import styles from "./dialog.module.css";

/** A question that needs an explicit choice; the safe one takes focus. */
export function Dialog(props: {
  readonly title: string;
  readonly confirm: string;
  readonly onConfirm: () => void;
  readonly onCancel: () => void;
  /** Off where only a click on a choice may close it (05 §5). */
  readonly isEscapable?: boolean;
  readonly children: ReactNode;
}) {
  return (
    <div
      className={styles["backdrop"]}
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        // Escape also stops a reply; with a dialog open it must not.
        event.stopPropagation();
        if (props.isEscapable === true) props.onCancel();
      }}
    >
      <div
        className={styles["dialog"]}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="dialog-title"
        aria-describedby="dialog-text"
      >
        <h2 id="dialog-title">{props.title}</h2>
        <div id="dialog-text">{props.children}</div>
        <div className={styles["actions"]}>
          <button type="button" autoFocus onClick={props.onCancel}>
            Cancel
          </button>
          <button type="button" onClick={props.onConfirm}>
            {props.confirm}
          </button>
        </div>
      </div>
    </div>
  );
}
