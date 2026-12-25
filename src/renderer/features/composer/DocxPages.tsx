import { useEffect, useRef, useState } from "react";
import styles from "./preview.module.css";
import type { Zoom } from "./zoom";

const FRAME_STYLE =
  "body{margin:0}.docx-wrapper{background:transparent!important;padding:0 16px!important}" +
  ".docx-wrapper>section.docx{margin-bottom:16px!important}";

/**
 * A Word file drawn in a frame that runs no script (S47). The frame is as tall as its
 * pages and takes no pointer or focus, so the dialog scrolls and hears Escape.
 */
export function DocxPages(props: {
  readonly name: string;
  readonly bytes: Uint8Array;
  readonly zoom: Zoom;
  readonly onFit: (scale: number) => void;
  readonly onFail: () => void;
}) {
  const { bytes, zoom, onFit, onFail } = props;
  const box = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const [drawn, setDrawn] = useState<{ width: number; fit: number }>();
  useEffect(() => {
    let isOpen = true;
    const page = frame.current?.contentDocument;
    if (page == null) return;
    import("docx-preview")
      .then(async ({ renderAsync }) => {
        const body = page.createElement("div");
        const rules = page.createElement("div");
        page.body.replaceChildren(rules, body);
        await renderAsync(bytes, body, rules, {
          // It would put the file's own HTML in a frame.
          renderAltChunks: false,
          // The content policy allows data URLs for pictures, not blobs.
          useBase64URL: true,
          ignoreFonts: true,
        });
        if (!isOpen) return;
        const style = page.createElement("style");
        style.textContent = FRAME_STYLE;
        page.head.replaceChildren(style);
        // Nothing to follow: a preview is only looked at (S12).
        for (const link of page.querySelectorAll("a[href]")) {
          link.removeAttribute("href");
        }
        const width =
          page.querySelector<HTMLElement>("section.docx")?.offsetWidth ?? 0;
        // The frame's side padding is scaled with the page.
        const room = box.current?.clientWidth ?? 0;
        const fit = width > 0 && room > 0 ? room / (width + 32) : 1;
        onFit(fit);
        setDrawn({ width, fit });
      })
      .catch(() => {
        if (isOpen) onFail();
      });
    return () => {
      isOpen = false;
    };
  }, [bytes, onFit, onFail]);
  useEffect(() => {
    const element = frame.current;
    const page = element?.contentDocument;
    if (element == null || page == null || drawn === undefined) return;
    const scale = zoom === "fit" ? drawn.fit : zoom;
    page.body.setAttribute("style", `zoom:${String(scale)}`);
    const width = Math.max(
      (drawn.width + 32) * scale,
      box.current?.clientWidth ?? 0,
    );
    const height = page.documentElement.scrollHeight;
    element.setAttribute(
      "style",
      `width:${String(width)}px;height:${String(height)}px`,
    );
  }, [zoom, drawn]);

  return (
    <div className={styles["pages"]} ref={box} tabIndex={0}>
      <iframe
        ref={frame}
        className={styles["frame"]}
        title={props.name}
        sandbox="allow-same-origin"
        tabIndex={-1}
      />
    </div>
  );
}
