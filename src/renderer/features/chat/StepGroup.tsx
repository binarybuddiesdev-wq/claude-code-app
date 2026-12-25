import { useState, type ReactNode } from "react";
import { Icon } from "../../ui/icons";
import styles from "./chat.module.css";
import type { Tool } from "./blocks";
import { LineCounts } from "./LineCounts";
import { lineCounts, runText } from "./step-text";

/** A run of finished steps in one row (F3). The steps are drawn once it is opened. */
export function StepGroup(props: {
  readonly tools: readonly Tool[];
  readonly children: ReactNode;
}) {
  const [isOpen, setOpen] = useState(false);
  const failed = props.tools.filter((tool) => tool.result?.isError).length;
  const total = { added: 0, removed: 0 };
  for (const tool of props.tools) {
    if (tool.result?.isError === true) continue;
    const lines = lineCounts(tool.toolName, tool.input);
    total.added += lines?.added ?? 0;
    total.removed += lines?.removed ?? 0;
  }
  return (
    <details className={styles["group"]} open={isOpen}>
      <summary
        className={styles["row"]}
        onClick={(event) => {
          event.preventDefault();
          setOpen(!isOpen);
        }}
      >
        <span className={styles["summary"]}>{runText(props.tools)}</span>
        <LineCounts {...total} />
        {failed > 0 && (
          <span className={styles["failed"]}>· {failed} failed</span>
        )}
        <Icon name="chevronDown" />
      </summary>
      {isOpen && <div className={styles["box"]}>{props.children}</div>}
    </details>
  );
}
