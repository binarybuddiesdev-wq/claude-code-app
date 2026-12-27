import { findAll, MAX_MATCHES } from "./find-all";

/** Left out: words that are there but not shown, such as inside a folded step. */
const isShown = (node: Node) => {
  const element = node.parentElement;
  if (element === null) return false;
  // Every browser the app runs in has it; the test DOM does not.
  return "checkVisibility" in element ? element.checkVisibility() : true;
};

/**
 * Marks the matches in an element's text without changing it, with the browser's own
 * highlights. `current` counts round the matches; `clear` takes the marks away.
 */
export function markMatches(
  layer: Element,
  query: string,
  current: number | undefined,
  limit: number = MAX_MATCHES,
): {
  readonly at: Element | null;
  readonly count: number;
  readonly clear: () => void;
} {
  const nodes: { readonly node: Node; readonly from: number }[] = [];
  const walker = document.createTreeWalker(layer, NodeFilter.SHOW_TEXT);
  let text = "";
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (!isShown(node)) continue;
    nodes.push({ node, from: text.length });
    text += node.textContent ?? "";
  }
  // By halving: there can be a great many pieces, and each match asks twice.
  const point = (index: number) => {
    let low = 0;
    let high = nodes.length - 1;
    while (low < high) {
      const middle = Math.ceil((low + high) / 2);
      if ((nodes[middle]?.from ?? 0) <= index) low = middle;
      else high = middle - 1;
    }
    const found = nodes[low];
    return found && { node: found.node, offset: index - found.from };
  };
  const found = findAll(text, query).slice(0, limit);
  const count = found.length;
  const chosen =
    current === undefined || count === 0
      ? undefined
      : ((current % count) + count) % count;
  const all = named("found");
  const now = named("found-current");
  const made: Range[] = [];
  let at: Element | null = null;
  for (const [index, from] of found.entries()) {
    const start = point(from);
    const end = point(from + query.length - 1);
    if (start === undefined || end === undefined) continue;
    if (index === chosen) at = start.node.parentElement;
    if (all === undefined || now === undefined) continue;
    const range = document.createRange();
    range.setStart(start.node, start.offset);
    range.setEnd(end.node, end.offset + 1);
    made.push(range);
    (index === chosen ? now : all).add(range);
  }
  return {
    at,
    count,
    clear: () => {
      for (const range of made) {
        all?.delete(range);
        now?.delete(range);
      }
    },
  };
}

/** One highlight a name for the whole window; undefined where there are none. */
function named(name: string): Highlight | undefined {
  if (typeof Highlight === "undefined") return undefined;
  const held = CSS.highlights.get(name);
  if (held !== undefined) return held;
  const made = new Highlight();
  CSS.highlights.set(name, made);
  return made;
}
