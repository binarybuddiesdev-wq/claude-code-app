import { useCallback, useState, type ReactNode } from "react";
import type { Attachment, DocumentType } from "../../../shared/chat";
import type { Result } from "../../../shared/errors";
import { Icon } from "../../ui/icons";
import { ago } from "../chats/ago";
import { ERROR_MESSAGES } from "../health/error-messages";
import { sizeOf } from "./attachment-detail";
import { XlsxSheets } from "./XlsxSheets";
import { DocxPages } from "./DocxPages";
import { PdfPages } from "./PdfPages";
import { PptxPages } from "./PptxPages";
import styles from "./preview.module.css";
import type { Zoom } from "./zoom";
import { ZoomMenu } from "./ZoomMenu";

/** A PDF, Word, Excel or PowerPoint file, inside the preview dialog (05 §5). */
export function DocumentPreview(props: {
  readonly item: Attachment;
  readonly type: DocumentType;
  readonly bytes: Uint8Array;
  readonly addedAt: string;
  readonly save: (attachmentId: string) => Promise<Result<void>>;
  /** More buttons for the header, before download. */
  readonly actions?: ReactNode;
  /** The dialog's close button, which sits after the zoom menu. */
  readonly close: ReactNode;
}) {
  const { item, type, bytes } = props;
  const [zoom, setZoom] = useState<Zoom>("fit");
  const [fit, setFit] = useState<number>();
  const [pages, setPages] = useState<number>();
  const [isBroken, setBroken] = useState(false);
  const [failure, setFailure] = useState<string>();
  // Worked out once, so it does not tick while the file is read.
  const [age] = useState(() =>
    type === "pdf" ? ago(props.addedAt, new Date()) : undefined,
  );
  const fail = useCallback(() => {
    setBroken(true);
  }, []);
  const count =
    pages === undefined
      ? undefined
      : `${String(pages)} ${pages === 1 ? "page" : "pages"}`;
  return (
    <>
      <header>
        <h2>{item.name}</h2>
        {fit !== undefined && (
          <ZoomMenu
            zoom={zoom}
            shown={zoom === "fit" ? fit : zoom}
            onZoom={setZoom}
          />
        )}
        {props.actions}
        <button
          type="button"
          className={styles["close"]}
          aria-label="Download"
          title="Download"
          onClick={() => {
            void props.save(item.attachmentId).then((saved) => {
              setFailure(
                saved.ok ? undefined : ERROR_MESSAGES[saved.error.code],
              );
            });
          }}
        >
          <Icon name="download" />
        </button>
        {props.close}
      </header>
      <p className={styles["about"]}>
        {[type.toUpperCase(), count, sizeOf(item.size), age]
          .filter((part) => part !== undefined)
          .join(" · ")}
      </p>
      {failure !== undefined && <p role="alert">{failure}</p>}
      {isBroken ? (
        <p role="alert">This file could not be shown.</p>
      ) : type === "pdf" ? (
        <PdfPages
          bytes={bytes}
          zoom={zoom}
          onFit={setFit}
          onPages={setPages}
          onFail={fail}
        />
      ) : type === "docx" ? (
        <DocxPages
          name={item.name}
          bytes={bytes}
          zoom={zoom}
          onFit={setFit}
          onFail={fail}
        />
      ) : type === "xlsx" ? (
        <XlsxSheets bytes={bytes} onFail={fail} />
      ) : (
        <PptxPages bytes={bytes} zoom={zoom} onFit={setFit} onFail={fail} />
      )}
    </>
  );
}
