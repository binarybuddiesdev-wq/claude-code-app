import type { Attachment } from "../../../shared/chat";
import styles from "./attachments.module.css";
import { FileFace, type LoadPreview } from "./FileFace";

/** Attached files as tiles: a picture for images, a page for the rest (05 §5). */
export function Attachments(props: {
  readonly items: readonly Attachment[];
  /** Absent in a sent message. */
  readonly onRemove?: (attachmentId: string) => void;
  /** Given where a click on a tile previews it. */
  readonly onOpen?: (item: Attachment) => void;
  /** Given for files not yet sent, so a PDF can show its first page. */
  readonly load?: LoadPreview;
}) {
  const { items, onRemove, onOpen } = props;
  return (
    <ul className={styles["list"]} aria-label="Attachments">
      {items.map((item) => {
        const face =
          item.thumbnail === undefined ? (
            <FileFace item={item} load={props.load} />
          ) : (
            <img src={item.thumbnail} alt={item.name} />
          );
        return (
          <li
            key={item.attachmentId}
            className={styles["tile"]}
            title={item.name}
          >
            {onOpen !== undefined && item.isPreviewable === true ? (
              <button
                type="button"
                className={styles["open"]}
                aria-label={`Open ${item.name}`}
                onClick={() => {
                  onOpen(item);
                }}
              >
                {face}
              </button>
            ) : (
              face
            )}
            {onRemove !== undefined && (
              <button
                type="button"
                className={styles["remove"]}
                aria-label={`Remove ${item.name}`}
                onClick={() => {
                  onRemove(item.attachmentId);
                }}
              >
                ×
              </button>
            )}
          </li>
        );
      })}
    </ul>
  );
}
