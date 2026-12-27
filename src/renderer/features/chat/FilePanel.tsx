import { useState } from "react";
import type { Attachment } from "../../../shared/chat";
import { Icon } from "../../ui/icons";
import { visible } from "../approvals/visible";
import { DocumentPreview } from "../composer/DocumentPreview";
import preview from "../composer/preview.module.css";
import { usePreview } from "../composer/use-preview";
import { ERROR_MESSAGES } from "../health/error-messages";
import styles from "./made-files.module.css";
import { describeMade } from "./made-kinds";
import type { SentFileActions } from "./SentFiles";

/** A file Claude made, beside the chat (F41). It never takes the keyboard by itself. */
export function FilePanel(props: {
  readonly item: Attachment;
  readonly actions: SentFileActions;
  readonly onClose: () => void;
}) {
  const { item, actions, onClose } = props;
  const found = usePreview(item.attachmentId, actions.load);
  const [failure, setFailure] = useState<string>();
  const shown = found?.ok === true ? found.value : undefined;
  const run = (action: SentFileActions["open"]) => () =>
    void action(item.attachmentId).then((done) => {
      setFailure(done.ok ? undefined : ERROR_MESSAGES[done.error.code]);
    });
  const open = (
    <button
      type="button"
      className={styles["open"]}
      onClick={run(actions.open)}
    >
      {describeMade(item.name).openLabel}
    </button>
  );
  const close = (
    <button
      type="button"
      className={preview["close"]}
      aria-label="Close preview"
      onClick={onClose}
    >
      <Icon name="close" />
    </button>
  );
  return (
    <aside
      aria-label="File preview"
      className={styles["panel"]}
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        // Escape also stops a reply; inside the panel it only closes it.
        event.stopPropagation();
        onClose();
      }}
    >
      {failure !== undefined && <p role="alert">{failure}</p>}
      {shown?.kind === "document" ? (
        <DocumentPreview
          item={item}
          type={shown.type}
          bytes={shown.bytes}
          addedAt={shown.addedAt}
          save={actions.save}
          actions={open}
          close={close}
        />
      ) : (
        <>
          <header>
            <h2>{visible(item.name)}</h2>
            {open}
            <button
              type="button"
              className={preview["close"]}
              aria-label="Download"
              title="Download"
              onClick={run(actions.save)}
            >
              <Icon name="download" />
            </button>
            {close}
          </header>
          {found?.ok === false && (
            <p role="alert">{ERROR_MESSAGES[found.error.code]}</p>
          )}
          {shown?.kind === "text" && (
            <>
              {/* Text only, whatever the file holds (S10). */}
              <pre tabIndex={0}>{shown.text}</pre>
              {shown.isCut && (
                <p className={preview["about"]}>Only the start is shown.</p>
              )}
            </>
          )}
        </>
      )}
    </aside>
  );
}
