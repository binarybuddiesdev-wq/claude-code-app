import type { KeyboardEvent, ReactNode } from "react";
import styles from "./dialog.module.css";

/** Tab goes round inside a dialog instead of leaving it. */
export function keepFocusInside(event: KeyboardEvent<HTMLElement>): void {
  if (event.key !== "Tab") return;
  const all = [
    ...event.currentTarget.querySelectorAll<HTMLElement>(
      "button:enabled, input:enabled, select, textarea, [tabindex='0']",
    ),
  ];
  const edge = event.shiftKey ? all[0] : all.at(-1);
  if (document.activeElement !== edge) return;
  event.preventDefault();
  (event.shiftKey ? all.at(-1) : all[0])?.focus();
}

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
        keepFocusInside(event);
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
