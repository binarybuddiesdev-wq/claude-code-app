import { Dialog } from "../../ui/Dialog";
import styles from "./folders.module.css";

/** S30. It needs an explicit choice, so Escape does not close it (05 §5). */
export function TrustDialog(props: {
  readonly path: string;
  readonly onTrust: () => void;
  readonly onCancel: () => void;
}) {
  return (
    <Dialog
      title="Do you trust this folder?"
      confirm="Trust this folder"
      onConfirm={props.onTrust}
      onCancel={props.onCancel}
    >
      <code className={styles["path"]}>{props.path}</code>
      <p>
        Project settings, hooks and MCP servers defined inside this folder can
        run code on this PC.
      </p>
    </Dialog>
  );
}
