import { Icon } from "../../ui/icons";
import styles from "./chat-title.module.css";

/** F48: opens the chat's environment and outputs beside it, or closes them. */
export function OutputsButton(props: { readonly onToggle: () => void }) {
  return (
    <button
      type="button"
      className={styles["outputs"]}
      aria-label="Environment and outputs"
      title="Environment and outputs"
      onClick={props.onToggle}
    >
      <Icon name="sidebar" />
    </button>
  );
}
