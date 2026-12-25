import type { Attachment } from "../../../shared/chat";
import { linesOf, sizeOf } from "./attachment-detail";
import styles from "./attachments.module.css";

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

/** Attached files as tiles: a picture for images, a page for the rest (05 §5). */
export function Attachments(props: {
  readonly items: readonly Attachment[];
  /** Absent in a sent message. */
  readonly onRemove?: (attachmentId: string) => void;
  /** Given where a click on a tile previews it. */
  readonly onOpen?: (item: Attachment) => void;
}) {
  const { items, onRemove, onOpen } = props;
  return (
    <ul className={styles["list"]} aria-label="Attachments">
      {items.map((item) => {
        const { head, tail, kind, glyph } = parts(item.name);
        const face =
          item.thumbnail === undefined ? (
            <span className={styles["file"]}>
              <span className={styles["page"]}>
                <svg viewBox="0 0 24 20" aria-hidden="true">
                  <path d={glyph} />
                </svg>
                {kind}
              </span>
              <span className={styles["text"]}>
                <span className={styles["name"]}>
                  <span className={styles["head"]}>{head}</span>
                  <span>{tail}</span>
                </span>
                <span className={styles["detail"]}>
                  {linesOf(item) ?? sizeOf(item.size)}
                </span>
              </span>
            </span>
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
