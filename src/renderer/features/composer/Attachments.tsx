import type { Attachment } from "../../../shared/chat";
import styles from "./attachments.module.css";

const size = (bytes: number) =>
  bytes < 1024
    ? `${String(bytes)} B`
    : bytes < 1024 * 1024
      ? `${String(Math.round(bytes / 1024))} KB`
      : `${(bytes / 1024 / 1024).toFixed(1)} MB`;

/** Attached files: thumbnails for images, chips for the rest (05 §5). */
export function Attachments(props: {
  readonly items: readonly Attachment[];
  /** Absent in a sent message. */
  readonly onRemove?: (attachmentId: string) => void;
}) {
  const { items, onRemove } = props;
  return (
    <ul className={styles["list"]} aria-label="Attachments">
      {items.map((item) => (
        <li key={item.attachmentId} className={styles["chip"]}>
          {item.thumbnail === undefined ? (
            <>
              <span className={styles["name"]}>{item.name}</span>
              <span className={styles["size"]}>{size(item.size)}</span>
            </>
          ) : (
            <img src={item.thumbnail} alt={item.name} title={item.name} />
          )}
          {onRemove !== undefined && (
            <button
              type="button"
              aria-label={`Remove ${item.name}`}
              onClick={() => {
                onRemove(item.attachmentId);
              }}
            >
              ×
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}
