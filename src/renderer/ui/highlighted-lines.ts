/** A stretch of a line's text: from, up to but not including. */
export type Range = readonly [number, number];

// highlight.js writes only span tags and escaped text, so this covers all of it.
const PARTS = /<span[^>]*>|<\/span>|&[#a-z0-9]+;|\n|[^<&\n]+/gi;

// Every line reopens what is still open, so hostile nesting multiplies with the lines.
const DEPTH = 50;
const LENGTH = 2_000_000;

/**
 * One piece of HTML for each line, each with its own tags opened and closed. Undefined
 * when that would be too much to build, and the code is then shown without colours.
 */
export function linesOf(html: string): readonly string[] | undefined {
  const open: string[] = [];
  const lines: string[] = [];
  let line = "";
  let length = 0;
  for (const [part] of html.matchAll(PARTS)) {
    if (part === "\n") {
      const whole = line + "</span>".repeat(open.length);
      length += whole.length;
      if (length > LENGTH) return undefined;
      lines.push(whole);
      line = open.join("");
      continue;
    }
    if (part === "</span>") open.pop();
    else if (part.startsWith("<")) {
      if (open.length === DEPTH) return undefined;
      open.push(part);
    }
    line += part;
  }
  return [...lines, line + "</span>".repeat(open.length)];
}

/** The same HTML with `ranges`, in order and apart, of its text inside `<mark>`. */
export function marked(html: string, ranges: readonly Range[]): string {
  let at = 0;
  // The first range that does not end before here, so each is looked at about once.
  let next = 0;
  let result = "";
  for (const [part] of html.matchAll(PARTS)) {
    if (part.startsWith("<")) {
      result += part;
      continue;
    }
    // An entity stands for one character and cannot be cut.
    const isEntity = part.startsWith("&");
    const length = isEntity ? 1 : part.length;
    const end = at + length;
    while ((ranges[next]?.[1] ?? Infinity) <= at) next += 1;
    let from = at;
    const add = (to: number, isIn: boolean) => {
      if (to <= from) return;
      const piece = isEntity ? part : part.slice(from - at, to - at);
      result += isIn ? `<mark>${piece}</mark>` : piece;
      from = to;
    };
    for (let n = next; (ranges[n]?.[0] ?? Infinity) < end; n += 1) {
      const [start, stop] = ranges[n] ?? [end, end];
      add(start, false);
      add(Math.min(stop, end), true);
    }
    add(end, false);
    at = end;
  }
  return result;
}
