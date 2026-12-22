/** At least this many characters a frame: about 120 a second. */
const STEP = 2;
/** Or this share of what is waiting, so a long reply never falls far behind. */
const CATCH_UP = 1 / 40;

/** How much of `text` to show one frame after showing `shown` characters. */
export function nextLength(text: string, shown: number): number {
  const waiting = text.length - shown;
  const length = Math.min(
    text.length,
    shown + Math.max(STEP, Math.ceil(waiting * CATCH_UP)),
  );
  // Not between the two halves of an emoji.
  return (text.codePointAt(length - 1) ?? 0) > 0xffff ? length + 1 : length;
}
