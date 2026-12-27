// Text to search can be untrusted and long: this bounds what one search can build (S47).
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
