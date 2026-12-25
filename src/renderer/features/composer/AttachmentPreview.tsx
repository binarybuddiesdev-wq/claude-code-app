import { useEffect, useState } from "react";
import type {
  Attachment,
  AttachmentPreview as Preview,
} from "../../../shared/chat";
import type { Result } from "../../../shared/errors";
import { keepFocusInside } from "../../ui/Dialog";
import { Icon } from "../../ui/icons";
import { ERROR_MESSAGES } from "../health/error-messages";
import { linesOf, sizeOf } from "./attachment-detail";
import { DocumentPreview } from "./DocumentPreview";
import styles from "./preview.module.css";

/** A click on a tile: an image over the window, or a file's text in a dialog (05 §5). */
export function AttachmentPreview(props: {
  readonly item: Attachment;
  readonly load: (attachmentId: string) => Promise<Result<Preview>>;
  readonly save: (attachmentId: string) => Promise<Result<void>>;
  readonly onClose: () => void;
}) {
  const { item, load } = props;
  const [preview, setPreview] = useState<Result<Preview>>();
  useEffect(() => {
    let isOpen = true;
    void load(item.attachmentId).then((loaded) => {
      if (isOpen) setPreview(loaded);
    });
    return () => {
      isOpen = false;
    };
  }, [item.attachmentId, load]);
  // Read while rendering, before the close button takes the focus.
  const [from] = useState(() => document.activeElement);
  // Back to the tile that was clicked.
  useEffect(
    () => () => {
      if (from instanceof HTMLElement) from.focus();
    },
    [from],
  );
  const shown = preview?.ok === true ? preview.value : undefined;
  const close = (
    <button
      type="button"
      className={styles["close"]}
      aria-label="Close preview"
      autoFocus
      onClick={props.onClose}
    >
      <Icon name="close" />
    </button>
  );
  const failure = preview?.ok === false && (
    <p role="alert">{ERROR_MESSAGES[preview.error.code]}</p>
  );
  return (
    <div
      className={styles[item.kind === "image" ? "over" : "backdrop"]}
      onClick={(event) => {
        if (event.target === event.currentTarget) props.onClose();
      }}
      onKeyDown={(event) => {
        keepFocusInside(event);
        if (event.key !== "Escape") return;
        // Escape also stops a reply; with a preview open it must not.
        event.stopPropagation();
        props.onClose();
      }}
    >
      {item.kind === "image" ? (
        <figure role="dialog" aria-modal="true" aria-label={item.name}>
          {close}
          {shown?.kind === "image" && <img src={shown.url} alt={item.name} />}
          {failure}
          <figcaption>{item.name}</figcaption>
        </figure>
      ) : (
        <div
          className={[
            styles["dialog"],
            shown?.kind === "document" && styles["wide"],
          ]
            .filter(Boolean)
            .join(" ")}
          role="dialog"
          aria-modal="true"
          aria-label={item.name}
        >
          {shown?.kind === "document" ? (
            <DocumentPreview
              item={item}
              type={shown.type}
              bytes={shown.bytes}
              addedAt={shown.addedAt}
              save={props.save}
              close={close}
            />
          ) : (
            <>
              <header>
                <h2>{item.name}</h2>
                {close}
              </header>
              <p className={styles["about"]}>
                {[
                  sizeOf(item.size),
                  linesOf(item),
                  "Formatting may be inconsistent from source",
                ]
                  .filter((part) => part !== undefined)
                  .join(" • ")}
              </p>
              {failure}
              {shown?.kind === "text" && (
                <>
                  {/* Text only, whatever the file holds (S10). Focusable, to scroll by keys. */}
                  <pre tabIndex={0}>{shown.text}</pre>
                  {shown.isCut && (
                    <p className={styles["about"]}>Only the start is shown.</p>
                  )}
                </>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
