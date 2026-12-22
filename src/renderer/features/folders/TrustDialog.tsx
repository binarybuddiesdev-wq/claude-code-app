import styles from "./folders.module.css";

/** S30. It needs an explicit choice, so Escape does not close it (05 §5). */
export function TrustDialog(props: {
  readonly path: string;
  readonly onTrust: () => void;
  readonly onCancel: () => void;
}) {
  return (
    <div className={styles["backdrop"]}>
      <div
        className={styles["dialog"]}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="trust-title"
        aria-describedby="trust-text"
      >
        <h2 id="trust-title">Do you trust this folder?</h2>
        <div id="trust-text">
          <code className={styles["path"]}>{props.path}</code>
          <p>
            Project settings, hooks and MCP servers defined inside this folder
            can run code on this PC.
          </p>
        </div>
        <div className={styles["actions"]}>
          {/* The safe choice takes focus. */}
          <button type="button" autoFocus onClick={props.onCancel}>
            Cancel
          </button>
          <button type="button" onClick={props.onTrust}>
            Trust this folder
          </button>
        </div>
      </div>
    </div>
  );
}
