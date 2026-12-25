import styles from "./chat.module.css";

/** "+2 −1", or nothing when neither is above zero. */
export function LineCounts(props: {
  readonly added: number;
  readonly removed: number;
}) {
  const { added, removed } = props;
  if (added === 0 && removed === 0) return null;
  return (
    <span className={styles["lines"]}>
      {added > 0 && <span className={styles["plus"]}>+{added}</span>}
      {added > 0 && removed > 0 && " "}
      {removed > 0 && <span className={styles["minus"]}>−{removed}</span>}
    </span>
  );
}
