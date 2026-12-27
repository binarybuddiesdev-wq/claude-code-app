import type { PDFDocumentProxy, PDFPageProxy } from "pdfjs-dist";
import type { TextContent } from "pdfjs-dist/types/src/display/api";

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

// The file is untrusted: the most words read for a search, or laid over the pages at one
// time, of a whole document (S47).
const MAX_CHARS = 2_000_000;
const MAX_ITEMS = 200_000;

export interface Budget {
  items: number;
  chars: number;
}

export const newBudget = (): Budget => ({ items: MAX_ITEMS, chars: MAX_CHARS });

/** pdf.js types what it streams as anything. */
const isTextContent = (value: unknown): value is TextContent =>
  typeof value === "object" &&
  value !== null &&
  "items" in value &&
  Array.isArray(value.items);

/** A page's words as they arrive, no further than the budget, which it takes from. */
export async function readText(
  page: Pick<PDFPageProxy, "streamTextContent">,
  budget: Budget,
) {
  const stream: ReadableStream<unknown> = page.streamTextContent();
  const reader = stream.getReader();
  const content: TextContent = { items: [], styles: {}, lang: null };
  const used = newBudget();
  used.items = 0;
  used.chars = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!isTextContent(value)) continue;
      Object.assign(content.styles, value.styles);
      content.lang ??= value.lang;
      for (const item of value.items) {
        if (budget.items <= 0 || budget.chars <= 0) break;
        const kept =
          "str" in item
            ? { ...item, str: item.str.slice(0, budget.chars) }
            : item;
        const length = "str" in kept ? kept.str.length : 0;
        content.items.push(kept);
        budget.items -= 1;
        budget.chars -= length;
        used.items += 1;
        used.chars += length;
      }
      if (budget.items <= 0 || budget.chars <= 0) {
        // pdf.js refuses to stop without a reason.
        await reader.cancel(new Error("Enough of this PDF was read"));
        break;
      }
    }
  } catch (error) {
    budget.items += used.items;
    budget.chars += used.chars;
    throw error;
  }
  return { content, used };
}

/** Each page's text, in the order the pages' text layers hold it. */
export async function textOfPages(pdf: PDFDocumentProxy): Promise<string[]> {
  const pages: string[] = [];
  const budget = newBudget();
  for (let number = 1; number <= pdf.numPages; number += 1) {
    if (budget.items <= 0 || budget.chars <= 0) break;
    const { content } = await readText(await pdf.getPage(number), budget);
    pages.push(
      content.items.map((item) => ("str" in item ? item.str : "")).join(""),
    );
  }
  return pages;
}

/**
 * Lays a page's words, unseen, over its picture, so they can be selected. Stopping takes
 * them away and gives back what they took of the budget.
 */
export function layText(
  pdf: PDFDocumentProxy,
  number: number,
  container: HTMLElement,
  scale: number,
  budget: Budget,
): { readonly done: Promise<void>; readonly stop: () => void } {
  let cancel = () => {};
  let taken: Budget | undefined;
  let isStopped = false;
  const giveBack = () => {
    budget.items += taken?.items ?? 0;
    budget.chars += taken?.chars ?? 0;
    taken = undefined;
  };
  const done = Promise.all([import("pdfjs-dist"), pdf.getPage(number)]).then(
    async ([pdfjs, page]) => {
      if (isStopped) return;
      const { content, used } = await readText(page, budget);
      taken = used;
      // Stopped while reading: nothing is laid.
      if (isLate()) {
        giveBack();
        return;
      }
      container.replaceChildren();
      // pdf.js sizes and places the words by this.
      container.style.setProperty("--total-scale-factor", String(scale));
      const layer = new pdfjs.TextLayer({
        textContentSource: content,
        container,
        viewport: page.getViewport({ scale }),
      });
      cancel = () => {
        layer.cancel();
      };
      await layer.render();
    },
  );
  const isLate = () => isStopped;
  return {
    done,
    stop: () => {
      isStopped = true;
      cancel();
      container.replaceChildren();
      giveBack();
    },
  };
}
