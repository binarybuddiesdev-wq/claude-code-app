import { useState } from "react";
import styles from "./sidebar.module.css";

/** Enter keeps the new name; Escape or leaving drops it. */
export function RenameInput(props: {
  readonly title: string;
  readonly label?: string;
  readonly maxLength?: number;
  /** Why the name cannot be used; the box then stays open. */
  readonly problem?: (name: string) => string | undefined;
  readonly className: string | undefined;
  readonly onRename: (title: string) => void;
  readonly onClose: () => void;
}) {
  const [name, setName] = useState(props.title);
  const problem = props.problem?.(name.trim());
  const input = (
    <input
      className={props.className}
      aria-label={props.label ?? "Chat name"}
      aria-invalid={problem !== undefined}
      maxLength={props.maxLength ?? 200}
      autoFocus
      value={name}
      onFocus={(event) => {
        event.target.select();
      }}
      onChange={(event) => {
        setName(event.target.value);
      }}
      onBlur={props.onClose}
      onKeyDown={(event) => {
        if (event.key === "Enter" && problem === undefined) {
          const title = name.trim();
          props.onClose();
          if (title !== "" && title !== props.title) props.onRename(title);
        }
        if (event.key === "Escape") {
          event.stopPropagation();
          props.onClose();
        }
      }}
    />
  );
  return (
    <>
      {input}
      {problem !== undefined && (
        <p className={styles["problem"]} role="alert">
          {problem}
        </p>
      )}
    </>
  );
}
