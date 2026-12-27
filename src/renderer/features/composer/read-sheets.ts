import type { Sheet } from "./sheets";
import XlsxWorker from "./xlsx.worker?worker";

// Far more than a real file of the sizes shown needs.
const LIMIT_MS = 10_000;

/** The part of a browser worker used here. */
export interface SheetsWorker {
  onmessage: ((event: MessageEvent<{ sheets: Sheet[] | null }>) => void) | null;
  onerror: ((event: ErrorEvent) => void) | null;
  postMessage(message: Uint8Array): void;
  terminate(): void;
}

/** Reads the sheets in a worker of the app's own, ended when done, late or not wanted. */
export function readSheets(
  bytes: Uint8Array,
  start: () => SheetsWorker = () => new XlsxWorker(),
  limit = LIMIT_MS,
): { readonly done: Promise<Sheet[]>; readonly stop: () => void } {
  const worker = start();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const stop = () => {
    clearTimeout(timer);
    worker.terminate();
  };
  const done = new Promise<Sheet[]>((resolve, reject) => {
    const fail = () => {
      stop();
      reject(new Error("The Excel file could not be read"));
    };
    timer = setTimeout(fail, limit);
    worker.onerror = fail;
    worker.onmessage = ({ data }) => {
      if (data.sheets === null) {
        fail();
        return;
      }
      stop();
      resolve(data.sheets);
    };
    worker.postMessage(bytes);
  });
  return { done, stop };
}
