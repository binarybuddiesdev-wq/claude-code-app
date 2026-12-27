import { describe, expect, it } from "vitest";
import { readText } from "../../../src/renderer/features/composer/pdf";

/** A page's words in two chunks; like pdf.js, it must be told why it is stopped. */
function page(words: readonly string[], fails = false) {
  let next = 0;
  return {
    streamTextContent: () =>
      new ReadableStream({
        // One chunk a pull: an error after queued ones would throw them away unread.
        pull(controller) {
          const str = words[next++];
          if (str !== undefined) {
            controller.enqueue({ items: [{ str }], styles: {}, lang: null });
          } else if (fails) controller.error(new Error("broken page"));
          else controller.close();
        },
        cancel(reason) {
          if (!(reason instanceof Error)) throw new Error("no reason");
        },
      }),
  };
}

describe("reading a PDF's words (S47)", () => {
  it("stops at the budget and says what it took", async () => {
    const budget = { items: 10, chars: 5 };

    const read = await readText(page(["abc", "defg", "hij"]), budget);

    expect(read.content.items).toHaveLength(2);
    expect(read.used).toEqual({ items: 2, chars: 5 });
    expect(budget).toEqual({ items: 8, chars: 0 });
  });

  it("gives back what a page that fails had taken", async () => {
    const budget = { items: 10, chars: 100 };

    await expect(readText(page(["abc"], true), budget)).rejects.toThrow();

    expect(budget).toEqual({ items: 10, chars: 100 });
  });
});
