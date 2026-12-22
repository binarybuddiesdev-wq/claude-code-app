import styles from "../../app/app.module.css";

/** The chat list arrives with history in Phase 4. */
export function Sidebar(props: { readonly onNewChat: () => void }) {
  return (
    <nav className={styles["sidebar"]} aria-label="Chats">
      <strong>Claude Code App</strong>
      <button type="button" onClick={props.onNewChat}>
        New chat
      </button>
    </nav>
  );
}
