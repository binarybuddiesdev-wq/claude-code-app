import { useCallback, useEffect, useState } from "react";

/** 05-UI §4: below this width the sidebar closes itself. */
const NARROW = 900;

export function useSidebar() {
  const [isOpen, setOpen] = useState(() => window.innerWidth >= NARROW);

  useEffect(() => {
    let wasWide = window.innerWidth >= NARROW;
    // Only crossing the width acts, so the user's own choice survives a resize.
    const onResize = () => {
      const isWide = window.innerWidth >= NARROW;
      if (isWide !== wasWide) setOpen(isWide);
      wasWide = isWide;
    };
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("resize", onResize);
    };
  }, []);

  const toggle = useCallback(() => {
    setOpen((open) => !open);
  }, []);
  return { isOpen, toggle };
}
