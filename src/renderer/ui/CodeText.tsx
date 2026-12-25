import type { Range } from "./highlighted-lines";

function split(text: string, marks: readonly Range[]) {
  const parts = marks.flatMap(([start, end], at) => [
    text.slice(at === 0 ? 0 : marks[at - 1]?.[1], start),
    <mark key={start}>{text.slice(start, end)}</mark>,
  ]);
  return [...parts, text.slice(marks.at(-1)?.[1] ?? 0)];
}

/** Code as highlight.js wrote it, or as plain text with `marks` until it has. */
export function CodeText(props: {
  readonly html: string | undefined;
  readonly text: string;
  readonly marks?: readonly Range[] | undefined;
}) {
  if (props.html !== undefined) {
    // S10: the one permitted use. highlight.js escapes the code it is given.
    return <code dangerouslySetInnerHTML={{ __html: props.html }} />;
  }
  return <code>{split(props.text, props.marks ?? [])}</code>;
}
