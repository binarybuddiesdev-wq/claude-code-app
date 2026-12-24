import type { Queued } from "../../stores/queue";
import { Icon } from "../../ui/icons";
import styles from "./composer.module.css";

/** Messages that are sent when the reply ends (F35), above the box. */
export function QueuedMessages(props: {
  readonly items: readonly Queued[];
  /** Puts it back in the box. */
  readonly onEdit: (id: number) => void;
  readonly onRemove: (id: number) => void;
}) {
  if (props.items.length === 0) return null;
  return (
    <ul className={styles["queue"]} aria-label="Sent after this reply">
      {props.items.map(({ id, text, attachments }) => {
        const shown =
          text.trim() === "" ? (attachments[0]?.name ?? "") : text.trim();
        return (
          <li key={id}>
            <Icon name="clock" />
            <span title={shown}>{shown}</span>
            {attachments.length > 0 && (
              <small>
                {attachments.length === 1
                  ? "1 file"
                  : `${String(attachments.length)} files`}
              </small>
            )}
            <button
              type="button"
              aria-label="Edit queued message"
              title="Put it back in the box"
              onClick={() => {
                props.onEdit(id);
              }}
            >
              <Icon name="edit" />
            </button>
            <button
              type="button"
              aria-label="Remove queued message"
              title="Do not send it"
              onClick={() => {
                props.onRemove(id);
              }}
            >
              ×
            </button>
          </li>
        );
      })}
    </ul>
  );
}
