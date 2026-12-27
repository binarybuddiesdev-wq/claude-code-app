import type { PptxViewer } from "@aiden0z/pptx-renderer";
import { useCallback, useEffect, useRef, useState } from "react";
import { withPlainCategories } from "./chart-labels";
import styles from "./preview.module.css";
import type { Zoom } from "./zoom";

// A short file can list one slide endlessly, and each listing is laid out.
const MAX_SLIDES = 500;

/**
 * A PowerPoint file drawn as its slides. The library builds them from DOM and SVG; they
 * take no pointer, and nothing outside the file is loaded or followed (S47).
 */
export function PptxPages(props: {
  readonly bytes: Uint8Array;
  readonly zoom: Zoom;
  readonly onFit: (scale: number) => void;
  readonly onFail: () => void;
}) {
  const { bytes, zoom, onFit, onFail } = props;
  const box = useRef<HTMLDivElement>(null);
  const deck = useRef<HTMLDivElement>(null);
  const [drawn, setDrawn] = useState<{ viewer: PptxViewer; fit: number }>();
  const [slide, setSlide] = useState(1);
  /** The slide across the middle of the view is the page being read. */
  const follow = useCallback(() => {
    const view = box.current?.getBoundingClientRect();
    if (view === undefined) return;
    const line = view.top + view.height / 2;
    const above = [...(deck.current?.children ?? [])].filter(
      (element) => element.getBoundingClientRect().top <= line,
    );
    setSlide(Math.max(above.length, 1));
  }, []);
  useEffect(() => {
    let isOpen = true;
    const abort = new AbortController();
    let viewer: PptxViewer | undefined;
    const container = deck.current;
    const scroller = box.current;
    if (container === null || scroller === null) return;
    import("@aiden0z/pptx-renderer")
      .then(async (library) => {
        if (!isOpen) return;
        viewer = new library.PptxViewer(container, {
          fitMode: "contain",
          scrollContainer: scroller,
          externalMedia: "block",
          lazyMedia: true,
          lazySlides: true,
        });
        // Counted by the library's own reader, before anything is laid out.
        const files = await library.parseZipLazyMedia(
          Uint8Array.from(bytes).buffer,
          library.RECOMMENDED_ZIP_LIMITS,
        );
        for (const [path, xml] of files.charts) {
          files.charts.set(path, withPlainCategories(xml));
        }
        const deckFile = library.buildPresentation(files, { lazySlides: true });
        const count = deckFile.slides.length;
        if (count === 0 || count > MAX_SLIDES) throw new Error("slide count");
        if (abort.signal.aborted) return;
        viewer.load(deckFile);
        await viewer.renderList({ windowed: true });
        const fit = container.clientWidth / viewer.slideWidth || 1;
        onFit(fit);
        setDrawn({ viewer, fit });
      })
      .catch(() => {
        if (isOpen) onFail();
      });
    return () => {
      isOpen = false;
      abort.abort();
      viewer?.destroy();
    };
  }, [bytes, onFit, onFail]);
  useEffect(() => {
    if (drawn === undefined) return;
    // 100 is the width that fits; the library takes 10 to 400.
    const percent = zoom === "fit" ? 100 : (zoom / drawn.fit) * 100;
    drawn.viewer
      .setZoom(Math.min(Math.max(percent, 10), 400))
      .then(follow)
      .catch(() => {});
  }, [zoom, drawn, follow]);
  return (
    <div className={styles["slides"]}>
      <div className={styles["pages"]} ref={box} tabIndex={0} onScroll={follow}>
        <div className={styles["deck"]} ref={deck} />
      </div>
      {drawn !== undefined && (
        <span className={styles["count"]}>
          Page {slide} / {drawn.viewer.slideCount}
        </span>
      )}
    </div>
  );
}
