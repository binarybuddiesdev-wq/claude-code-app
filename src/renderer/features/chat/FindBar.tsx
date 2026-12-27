import { useEffect, useRef, useState } from "react";
import { markMatches } from "../../ui/mark-matches";
import styles from "./find.module.css";

const log = () => document.querySelector('[role="log"]');

/** Ctrl+F: finds words in the chat on show. Enter goes on, Shift+Enter back (F42). */
export function FindBar() {
  const [isOpen, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const [count, setCount] = useState(0);
  const box = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!event.ctrlKey || event.shiftKey || event.altKey) return;
      if (event.key.toLowerCase() !== "f") return;
      if (document.querySelector("[aria-modal]") !== null) return;
      event.preventDefault();
      setOpen(true);
      box.current?.select();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
    };
  }, []);
  useEffect(() => {
    const element = log();
    if (!isOpen || element === null || query === "") return;
    let marked: ReturnType<typeof markMatches> | undefined;
    let frame = 0;
    const mark = (isMove: boolean) => {
      marked?.clear();
      marked = markMatches(element, query, index);
      setCount(marked.count);
      const { at } = marked;
      // Every browser the app runs in has it; the test DOM does not.
      if (isMove && at !== null && "scrollIntoView" in at) {
        at.scrollIntoView({ block: "center" });
      }
    };
    frame = requestAnimationFrame(() => {
      mark(true);
    });
    // A reply that is still arriving is searched too, without moving the reader.
    const changed = new MutationObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        mark(marked === undefined);
      });
    });
    changed.observe(element, {
      childList: true,
      subtree: true,
      characterData: true,
      attributeFilter: ["open", "hidden"],
    });
    return () => {
      changed.disconnect();
      cancelAnimationFrame(frame);
      marked?.clear();
    };
  }, [isOpen, query, index]);
  if (!isOpen) return null;
  const total = query === "" ? 0 : count;
  const now = total === 0 ? 0 : ((index % total) + total) % total;
  // Kept within the count, so text arriving later does not move the place.
  const go = (step: number) => {
    if (total > 0) setIndex((now + step + total) % total);
  };
  const close = () => {
    setOpen(false);
  };
  return (
    <div className={styles["anchor"]}>
      <div
        className={styles["bar"]}
        role="search"
        // On the whole bar: from a button too, it closes this and stops no reply.
        onKeyDown={(event) => {
          if (event.key !== "Escape") return;
          event.stopPropagation();
          event.preventDefault();
          close();
        }}
      >
        <input
          ref={box}
          type="search"
          aria-label="Find in chat"
          placeholder="Find in chat"
          autoFocus
          maxLength={200}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setIndex(0);
          }}
          onKeyDown={(event) => {
            if (event.key !== "Enter") return;
            event.preventDefault();
            go(event.shiftKey ? -1 : 1);
          }}
        />
        <output>
          {query === ""
            ? ""
            : total === 0
              ? "No matches"
              : `${String(now + 1)} of ${String(total)}`}
        </output>
        <button
          type="button"
          disabled={total === 0}
          onClick={() => {
            go(-1);
          }}
        >
          Previous
        </button>
        <button
          type="button"
          disabled={total === 0}
          onClick={() => {
            go(1);
          }}
        >
          Next
        </button>
        <button type="button" aria-label="Close find" onClick={close}>
          ×
        </button>
      </div>
    </div>
  );
}
