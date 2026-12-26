import { describe, expect, it, vi } from "vitest";
import { slowIpc } from "../../fakes/slow-ipc";

describe("the end-to-end build's slow replies", () => {
  it("takes a request at once and answers it late", async () => {
    vi.useFakeTimers();
    const taken: unknown[] = [];
    let run: (event: null, payload: unknown) => Promise<unknown> = () =>
      Promise.resolve();
    slowIpc<null>(
      {
        handle: (_channel, listener) => {
          run = listener;
        },
      },
      300,
    ).handle("save", (_event, payload) => {
      taken.push(payload);
      return Promise.resolve("saved");
    });
    let answer: unknown;

    void run(null, "name").then((value) => {
      answer = value;
    });

    expect(taken).toEqual(["name"]);
    await vi.advanceTimersByTimeAsync(299);
    expect(answer).toBeUndefined();
    await vi.advanceTimersByTimeAsync(1);
    expect(answer).toBe("saved");
    vi.useRealTimers();
  });
});
