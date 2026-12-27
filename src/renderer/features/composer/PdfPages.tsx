import type { PDFDocumentProxy } from "pdfjs-dist";
import { useEffect, useRef, useState } from "react";
import {
  CSS_PER_POINT,
  drawPage,
  layText,
  newBudget,
  openPdf,
  type Budget,
} from "./pdf";
import { PdfSearch, type Found } from "./PdfSearch";
import styles from "./preview.module.css";
import { markMatches } from "../../ui/mark-matches";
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
    /** What the words laid over all its pages may still take. */
    readonly budget: Budget;
  }>();
  const [found, setFound] = useState<Found>();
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
          budget: newBudget(),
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
    <div className={styles["document"]}>
      {opened !== undefined && (
        <PdfSearch pdf={opened.pdf} onFound={setFound} />
      )}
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
              query={found?.query ?? ""}
              current={found?.page === index + 1 ? found.at : undefined}
              limit={found?.counts[index] ?? 0}
              budget={opened.budget}
            />
          ))}
      </div>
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
  /** What is searched for, and which of this page's matches is the current one. */
  readonly query: string;
  readonly current: number | undefined;
  readonly limit: number;
  readonly budget: Budget;
}) {
  const { pdf, number, scale, width, height, query, current, limit, budget } =
    props;
  const canvas = useRef<HTMLCanvasElement>(null);
  const words = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const [isNear, setNear] = useState(false);
  /** As `isNear`, but not kept: words out of view are taken away again. */
  const [isInView, setInView] = useState(false);
  /** The scale the words were last laid at; marks are made only on finished ones. */
  const [laid, setLaid] = useState<number>();
  useEffect(() => {
    const element = canvas.current;
    if (element === null) return;
    const observer = new IntersectionObserver(
      (entries) => {
        const isSeen = entries.some((entry) => entry.isIntersecting);
        setInView(isSeen);
        if (isSeen) setNear(true);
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
  useEffect(() => {
    const element = words.current;
    if (element === null || !isInView) return;
    const laying = layText(pdf, number, element, scale, budget);
    let isOpen = true;
    // Words that cannot be laid leave the page as a picture; so does stopping.
    laying.done.then(
      () => {
        if (isOpen) setLaid(scale);
      },
      () => {},
    );
    return () => {
      isOpen = false;
      setLaid(undefined);
      laying.stop();
    };
  }, [pdf, number, scale, isInView, budget]);
  // The current match's page comes into view, which also has it drawn.
  useEffect(() => {
    if (current !== undefined) {
      sheet.current?.scrollIntoView({ block: "nearest" });
    }
  }, [current]);
  useEffect(() => {
    const element = words.current;
    if (element === null || laid === undefined || query === "") return;
    const marked = markMatches(element, query, current, limit);
    marked.at?.scrollIntoView({ block: "center", inline: "nearest" });
    return marked.clear;
  }, [laid, query, current, limit]);
  return (
    <div ref={sheet} className={styles["sheet"]}>
      <canvas
        ref={canvas}
        className={styles["page"]}
        role="img"
        aria-label={`Page ${String(number)} of ${String(pdf.numPages)}`}
        style={{ width: width * scale, height: height * scale }}
      />
      <div ref={words} className={styles["words"]} />
    </div>
  );
}
