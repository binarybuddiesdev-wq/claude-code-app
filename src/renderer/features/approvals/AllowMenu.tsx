import { useState } from "react";
import { Icon } from "../../ui/icons";
import styles from "./approvals.module.css";

/**
 * The chevron beside "Allow once". Its own menu, not `ui/Menu`: opening it must focus
 * no answer, and only the pointer may choose one (S26).
 */
export function AllowMenu(props: {
  readonly isDisabled: boolean;
  readonly onAlways: () => void;
}) {
  const [isOpen, setOpen] = useState(false);
  return (
    <span
      className={styles["more"]}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
      onKeyDown={(event) => {
        if (event.key !== "Escape" || !isOpen) return;
        // Escape also stops a reply; with this open it only closes it.
        event.stopPropagation();
        setOpen(false);
      }}
    >
      <button
        type="button"
        className={styles["chevron"]}
        aria-label="More ways to allow"
        aria-expanded={isOpen}
        disabled={props.isDisabled}
        onClick={() => {
          setOpen(!isOpen);
        }}
      >
        <Icon name="chevronDown" />
      </button>
      {isOpen && (
        <span className={styles["menu"]}>
          <button
            type="button"
            disabled={props.isDisabled}
            onClick={(event) => {
              if (event.detail === 1) props.onAlways();
            }}
          >
            Always allow in this chat
          </button>
        </span>
      )}
    </span>
  );
}
