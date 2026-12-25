import { useEffect, useState } from "react";
import { highlight } from "./highlight";

/** Highlighted HTML, once its language is loaded; undefined until then or if unknown. */
export function useHighlighted(
  code: string,
  language: string,
): string | undefined {
  const [done, setDone] = useState<{ code: string; html: string }>();

  useEffect(() => {
    let isCurrent = true;
    void highlight(code, language).then((html) => {
      if (isCurrent && html !== null) setDone({ code, html });
    });
    return () => {
      isCurrent = false;
    };
  }, [code, language]);

  return done?.code === code ? done.html : undefined;
}
