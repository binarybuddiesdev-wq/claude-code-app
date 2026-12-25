import { useCallback, useState, type ReactNode } from "react";
import type { Attachment, DocumentType } from "../../../shared/chat";
import { sizeOf } from "./attachment-detail";
import { DocxPages } from "./DocxPages";
import { PdfPages } from "./PdfPages";
import styles from "./preview.module.css";
import { SlideText } from "./SlideText";
import type { Zoom } from "./zoom";
import { ZoomMenu } from "./ZoomMenu";

/** A PDF, Word or PowerPoint file, inside the preview dialog (05 §5). */
export function DocumentPreview(props: {
  readonly item: Attachment;
  readonly type: DocumentType;
  readonly bytes: Uint8Array;
  /** The dialog's close button, which sits after the zoom menu. */
  readonly close: ReactNode;
}) {
  const { item, type, bytes } = props;
  const [zoom, setZoom] = useState<Zoom>("fit");
  const [fit, setFit] = useState<number>();
  const [pages, setPages] = useState<number>();
  const [isBroken, setBroken] = useState(false);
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
        {props.close}
      </header>
      <p className={styles["about"]}>
        {[type.toUpperCase(), count, sizeOf(item.size)]
          .filter((part) => part !== undefined)
          .join(" · ")}
        {type === "pptx" && " · Text only: pictures and layout are not shown"}
      </p>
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
      ) : (
        <SlideText bytes={bytes} onFail={fail} />
      )}
    </>
  );
}
