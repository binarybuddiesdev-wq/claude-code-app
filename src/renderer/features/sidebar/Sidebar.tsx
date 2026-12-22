import { Icon } from "../../ui/icons";
import styles from "./sidebar.module.css";

/** The saved chat list arrives with history in Phase 4. */
export function Sidebar(props: {
  readonly chatTitle: string | null;
  readonly onToggle: () => void;
  readonly onNewChat: () => void;
}) {
  return (
    <nav className={styles["sidebar"]} aria-label="Chats">
      <div className={styles["top"]}>
        <button
          type="button"
          className={styles["iconButton"]}
          aria-label="Close sidebar"
          title="Close sidebar (Ctrl+B)"
          onClick={props.onToggle}
        >
          <Icon name="sidebar" />
        </button>
      </div>
      <button
        type="button"
        className={styles[props.chatTitle === null ? "selected" : "row"]}
        onClick={props.onNewChat}
      >
        <Icon name="plus" />
        New
      </button>
      {props.chatTitle === null ? (
        <p className={styles["hint"]}>Chats you start will show up here</p>
      ) : (
        <>
          <h2 className={styles["label"]}>Recents</h2>
          <div className={styles["selected"]} aria-current="page">
            <span>{props.chatTitle}</span>
          </div>
        </>
      )}
      <div className={styles["footer"]}>Claude Code App</div>
    </nav>
  );
}
