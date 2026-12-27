import { afterEach, describe, expect, it, vi } from "vitest";
import {
  readSheets,
  type SheetsWorker,
} from "../../../src/renderer/features/composer/read-sheets";

/** Stands in for the browser's worker, which answers when the test says. */
class FakeWorker implements SheetsWorker {
  onmessage: SheetsWorker["onmessage"] = null;
  onerror: SheetsWorker["onerror"] = null;
  posted: unknown;
  isEnded = false;
  postMessage(message: unknown) {
    this.posted = message;
  }
  terminate() {
    this.isEnded = true;
  }
  answer(sheets: [] | null) {
    this.onmessage?.(new MessageEvent("message", { data: { sheets } }));
  }
}

const bytes = new Uint8Array([1]);
const reading = (limit = 1000) => {
  const worker = new FakeWorker();
  return { worker, ...readSheets(bytes, () => worker, limit) };
};

afterEach(() => {
  vi.useRealTimers();
});

describe("reading Excel apart from the window (S47)", () => {
  it("gives the sheets the worker read, and ends it", async () => {
    const { worker, done } = reading();
    worker.answer([]);

    await expect(done).resolves.toEqual([]);
    expect(worker.posted).toBe(bytes);
    expect(worker.isEnded).toBe(true);
  });

  it("fails for a file the worker could not read", async () => {
    const { worker, done } = reading();
    worker.answer(null);

    await expect(done).rejects.toThrow();
    expect(worker.isEnded).toBe(true);
  });

  it("ends a worker that takes too long", async () => {
    vi.useFakeTimers();
    const { worker, done } = reading(1000);
    const failed = expect(done).rejects.toThrow();

    await vi.advanceTimersByTimeAsync(1000);

    await failed;
    expect(worker.isEnded).toBe(true);
  });

  it("ends the worker when the preview is closed", () => {
    const { worker, stop } = reading();

    stop();

    expect(worker.isEnded).toBe(true);
  });
});
