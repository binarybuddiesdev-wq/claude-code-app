import type { PDFDocumentProxy } from "pdfjs-dist";
import { useEffect, useRef, useState } from "react";
import { CSS_PER_POINT, drawPage, openPdf } from "./pdf";
import styles from "./preview.module.css";
import type { Zoom } from "./zoom";

/** Every page of a PDF, each drawn when it comes near the view. */
export function PdfPages(props: {
  readonly bytes: Uint8Array;
  readonly zoom: Zoom;
  /** The scale that fits the width, once it is known. */
  readonly onFit: (scale: number) => void;
  readonly onPages: (count: number) => void;
  readonly onFail: () => void;
}) {
  const { bytes, zoom, onFit, onPages, onFail } = props;
  const box = useRef<HTMLDivElement>(null);
  const [opened, setOpened] = useState<{
    readonly pdf: PDFDocumentProxy;
    readonly width: number;
    readonly height: number;
    readonly fit: number;
  }>();
  useEffect(() => {
    let isOpen = true;
    let pdf: PDFDocumentProxy | undefined;
    openPdf(bytes)
      .then(async (found) => {
        pdf = found;
        const first = (await found.getPage(1)).getViewport({ scale: 1 });
        if (!isOpen) return;
        const room = (box.current?.clientWidth ?? 0) - 32;
        const fit = room / (first.width * CSS_PER_POINT);
        onPages(found.numPages);
        onFit(fit);
        setOpened({
          pdf: found,
          width: first.width,
          height: first.height,
          fit,
        });
      })
      .catch(() => {
        if (isOpen) onFail();
      });
    return () => {
      isOpen = false;
      void pdf?.loadingTask.destroy();
    };
  }, [bytes, onFit, onPages, onFail]);

  return (
    <div className={styles["pages"]} ref={box} tabIndex={0}>
      {opened !== undefined &&
        Array.from({ length: opened.pdf.numPages }, (_, index) => (
          <PdfPage
            key={index + 1}
            pdf={opened.pdf}
            number={index + 1}
            scale={(zoom === "fit" ? opened.fit : zoom) * CSS_PER_POINT}
            width={opened.width}
            height={opened.height}
          />
        ))}
    </div>
  );
}

function PdfPage(props: {
  readonly pdf: PDFDocumentProxy;
  readonly number: number;
  readonly scale: number;
  /** The first page's size, held until this one is drawn. */
  readonly width: number;
  readonly height: number;
}) {
  const { pdf, number, scale, width, height } = props;
  const canvas = useRef<HTMLCanvasElement>(null);
  const [isNear, setNear] = useState(false);
  useEffect(() => {
    const element = canvas.current;
    if (element === null) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) setNear(true);
      },
      { rootMargin: "600px" },
    );
    observer.observe(element);
    return () => {
      observer.disconnect();
    };
  }, []);
  useEffect(() => {
    const element = canvas.current;
    if (element === null || !isNear) return;
    const drawing = drawPage(pdf, number, element, scale);
    // A page that cannot be drawn stays blank; stopping one also ends here.
    drawing.done.catch(() => {});
    return drawing.stop;
  }, [pdf, number, scale, isNear]);
  return (
    <canvas
      ref={canvas}
      className={styles["page"]}
      role="img"
      aria-label={`Page ${String(number)} of ${String(pdf.numPages)}`}
      style={{ width: width * scale, height: height * scale }}
    />
  );
}
