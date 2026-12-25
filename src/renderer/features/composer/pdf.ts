import type { PDFDocumentProxy } from "pdfjs-dist";

// A page larger than this is drawn smaller, so one page cannot take all the memory.
const MAX_CANVAS_PIXELS = 16_000_000;
/** PDF lengths are in points; the screen's are 96 to the inch. */
export const CSS_PER_POINT = 96 / 72;

/** Loaded on first use: most chats never open a PDF. Draws only; no links, no scripts. */
export async function openPdf(bytes: Uint8Array): Promise<PDFDocumentProxy> {
  const [pdfjs, worker] = await Promise.all([
    import("pdfjs-dist"),
    import("pdfjs-dist/build/pdf.worker.min.mjs?url"),
  ]);
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  return pdfjs.getDocument({
    // It takes the buffer for its worker, so it gets a copy.
    data: bytes.slice(),
    // The content policy allows neither, and nothing may be fetched.
    useWasm: false,
    useWorkerFetch: false,
    useSystemFonts: true,
  }).promise;
}

/** Draws one page at `scale` screen pixels per point; returns a way to stop. */
export function drawPage(
  pdf: PDFDocumentProxy,
  number: number,
  canvas: HTMLCanvasElement,
  scale: number,
): { readonly done: Promise<void>; readonly stop: () => void } {
  let stop = () => {};
  let isStopped = false;
  const done = pdf.getPage(number).then(async (page) => {
    if (isStopped) return;
    const natural = page.getViewport({ scale: 1 });
    const wanted = scale * window.devicePixelRatio;
    const most = Math.sqrt(
      MAX_CANVAS_PIXELS / (natural.width * natural.height),
    );
    const viewport = page.getViewport({ scale: Math.min(wanted, most) });
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    canvas.style.width = `${String(natural.width * scale)}px`;
    canvas.style.height = `${String(natural.height * scale)}px`;
    const task = page.render({ canvas, viewport });
    stop = () => {
      task.cancel();
    };
    await task.promise;
  });
  return {
    done,
    stop: () => {
      isStopped = true;
      stop();
    },
  };
}
