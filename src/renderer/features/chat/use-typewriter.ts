import { useEffect, useState } from "react";
import { nextLength } from "./reveal";

/** The part of a live reply typed out so far; other text is returned whole. */
export function useTypewriter(text: string, isLive: boolean): string {
  const [shown, setShown] = useState(() =>
    isLive && !window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ? 0
      : Number.POSITIVE_INFINITY,
  );
  useEffect(() => {
    if (shown >= text.length) return;
    const frame = requestAnimationFrame(() => {
      setShown(nextLength(text, shown));
    });
    return () => {
      cancelAnimationFrame(frame);
    };
  }, [text, shown]);
  return text.slice(0, shown);
}
