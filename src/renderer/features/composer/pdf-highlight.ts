import { findAll } from "./pdf-search";

/**
 * Marks the matches in a page's text without changing it, with the browser's own
 * highlights; returns the current one and a way to take the marks away.
 */
export function markMatches(
  layer: HTMLElement,
  query: string,
  current: number | undefined,
  /** This page's share of the most that may be marked. */
  limit: number,
): { readonly at: Element | null; readonly clear: () => void } {
  const nodes: { readonly node: Node; readonly from: number }[] = [];
  const walker = document.createTreeWalker(layer, NodeFilter.SHOW_TEXT);
  let text = "";
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    nodes.push({ node, from: text.length });
    text += node.textContent ?? "";
  }
  // By halving: a page can hold a great many pieces, and each match asks twice.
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
  const all = named("pdf-match");
  const chosen = named("pdf-current");
  const made: Range[] = [];
  let at: Element | null = null;
  for (const [index, from] of findAll(text, query).slice(0, limit).entries()) {
    const start = point(from);
    const end = point(from + query.length - 1);
    if (start === undefined || end === undefined) continue;
    const range = document.createRange();
    range.setStart(start.node, start.offset);
    range.setEnd(end.node, end.offset + 1);
    made.push(range);
    if (index === current) {
      chosen.add(range);
      at = start.node.parentElement;
    } else all.add(range);
  }
  return {
    at,
    clear: () => {
      for (const range of made) {
        all.delete(range);
        chosen.delete(range);
      }
    },
  };
}

/** One highlight a name for the whole window; every page adds to it. */
function named(name: string): Highlight {
  const held = CSS.highlights.get(name);
  if (held !== undefined) return held;
  const made = new Highlight();
  CSS.highlights.set(name, made);
  return made;
}
