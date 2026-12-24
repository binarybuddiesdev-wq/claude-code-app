import { useState, type ReactNode } from "react";
import { Icon } from "../../ui/icons";
import styles from "./chat.module.css";
import type { Tool } from "./blocks";
import { runText } from "./step-text";

/** A run of finished steps in one row (F3). The steps are drawn once it is opened. */
export function StepGroup(props: {
  readonly tools: readonly Tool[];
  readonly children: ReactNode;
}) {
  const [isOpen, setOpen] = useState(false);
  const failed = props.tools.filter((tool) => tool.result?.isError).length;
  return (
    <details className={styles["group"]} open={isOpen}>
      <summary
        className={styles["row"]}
        onClick={(event) => {
          event.preventDefault();
          setOpen(!isOpen);
        }}
      >
        <span className={styles["name"]}>{runText(props.tools)}</span>
        {failed > 0 && (
          <span className={styles["failed"]}>· {failed} failed</span>
        )}
        <Icon name="chevronDown" />
      </summary>
      {isOpen && props.children}
    </details>
  );
}
