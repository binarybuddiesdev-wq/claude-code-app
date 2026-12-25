import { useEffect, useState } from "react";
import type { Attachment, AttachmentPreview } from "../../../shared/chat";
import type { Result } from "../../../shared/errors";
import { linesOf, sizeOf } from "./attachment-detail";
import styles from "./attachments.module.css";
import { drawPage, openPdf } from "./pdf";

export type LoadPreview = (
  attachmentId: string,
) => Promise<Result<AttachmentPreview>>;

/** The drawing on a file's page, by its ending. */
const GLYPHS = {
  text: "M2 2h20M2 7h20M2 12h20M2 17h12",
  code: "M2 2h8M7 7h13M7 12h10M2 17h8",
  table: "M2 2h20v16H2zM2 7h20M2 12h20M9 2v16M16 2v16",
  slides: "M2 2h20v13H2zM6 7h12M6 11h8",
};
const GLYPH_OF: Readonly<Record<string, keyof typeof GLYPHS>> = {
  csv: "table",
  tsv: "table",
  xls: "table",
  xlsx: "table",
  ppt: "slides",
  pptx: "slides",
  html: "code",
  css: "code",
  js: "code",
  jsx: "code",
  ts: "code",
  tsx: "code",
  json: "code",
  py: "code",
  cs: "code",
  java: "code",
  sql: "code",
  xml: "code",
  yaml: "code",
  yml: "code",
};

/** The end of a long name that stays in sight when its tile cuts the middle. */
const TAIL = 7;

/** The tile's drawing of a PDF's page: 38px wide, as the glyph box is. */
const FACE_WIDTH = 38;

function parts(name: string) {
  const dot = name.lastIndexOf(".");
  const stem = dot > 0 ? name.slice(0, dot) : name;
  const ending = dot > 0 ? name.slice(dot + 1) : "";
  const at = stem.length > TAIL * 2 ? stem.length - TAIL : stem.length;
  return {
    head: stem.slice(0, at),
    tail: stem.slice(at),
    kind: ending === "" ? "FILE" : ending.slice(0, 4).toUpperCase(),
    glyph: GLYPHS[GLYPH_OF[ending.toLowerCase()] ?? "text"],
  };
}

/** A PDF's first page and page count; nothing until read, or if it cannot be. */
function usePdfFace(item: Attachment, load: LoadPreview | undefined) {
  const [face, setFace] = useState<{ image: string; pages: number }>();
  const isPdf = item.isPreviewable === true && /\.pdf$/i.test(item.name);
  useEffect(() => {
    if (!isPdf || load === undefined) return;
    let isShown = true;
    const read = async () => {
      const found = await load(item.attachmentId);
      if (!found.ok || found.value.kind !== "document") return;
      const pdf = await openPdf(found.value.bytes);
      try {
        const { width } = (await pdf.getPage(1)).getViewport({ scale: 1 });
        const canvas = document.createElement("canvas");
        await drawPage(pdf, 1, canvas, FACE_WIDTH / width).done;
        const image = canvas.toDataURL();
        if (isShown) setFace({ image, pages: pdf.numPages });
      } finally {
        void pdf.loadingTask.destroy();
      }
    };
    // A file that cannot be read keeps the plain tile; opening it says why.
    read().catch(() => {});
    return () => {
      isShown = false;
    };
  }, [isPdf, item.attachmentId, load]);
  return face;
}

/** A tile for a file that is not an image. */
export function FileFace(props: {
  readonly item: Attachment;
  readonly load?: LoadPreview | undefined;
}) {
  const { item } = props;
  const { head, tail, kind, glyph } = parts(item.name);
  const pdf = usePdfFace(item, props.load);
  return (
    <span className={styles["file"]}>
      {pdf === undefined ? (
        <span className={styles["page"]}>
          <svg viewBox="0 0 24 20" aria-hidden="true">
            <path d={glyph} />
          </svg>
          {kind}
        </span>
      ) : (
        <img className={styles["sheet"]} src={pdf.image} alt="" />
      )}
      <span className={styles["text"]}>
        <span className={styles["name"]}>
          <span className={styles["head"]}>{head}</span>
          <span>{tail}</span>
        </span>
        <span className={styles["detail"]}>
          {pdf === undefined
            ? (linesOf(item) ?? sizeOf(item.size))
            : `${String(pdf.pages)} ${pdf.pages === 1 ? "page" : "pages"}`}
        </span>
      </span>
    </span>
  );
}
