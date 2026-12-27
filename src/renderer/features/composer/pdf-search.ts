// The file is untrusted: this bounds what one search can build (S47).
export const MAX_MATCHES = 1_000;

/** Where `query` starts in `text`, ignoring case. */
export function findAll(text: string, query: string): number[] {
  if (query === "") return [];
  // Not by lower-casing both, which can change a text's length and so every place.
  const literal = query.replace(/[\\^$.*+?()[\]{}|]/g, "\\$&");
  const found: number[] = [];
  for (const match of text.matchAll(new RegExp(literal, "giu"))) {
    found.push(match.index);
    if (found.length === MAX_MATCHES) break;
  }
  return found;
}

/** How many matches each page has, together no more than may be shown. */
export function matchesIn(pages: readonly string[], query: string): number[] {
  let room = MAX_MATCHES;
  return pages.map((text) => {
    const count = Math.min(findAll(text, query).length, room);
    room -= count;
    return count;
  });
}

/** The page of the match numbered `index` from 0, and which of that page's it is. */
export function placeOf(
  counts: readonly number[],
  index: number,
): { readonly page: number; readonly at: number } | undefined {
  let before = 0;
  for (const [page, count] of counts.entries()) {
    if (index < before + count) return { page: page + 1, at: index - before };
    before += count;
  }
  return undefined;
}
