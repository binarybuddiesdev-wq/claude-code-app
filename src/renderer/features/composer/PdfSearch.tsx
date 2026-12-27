import type { PDFDocumentProxy } from "pdfjs-dist";
import { useEffect, useRef, useState } from "react";
import { textOfPages } from "./pdf";
import { matchesIn, placeOf } from "./pdf-search";
import styles from "./preview.module.css";

export interface Found {
  readonly query: string;
  /** How many matches each page has, of those that are shown. */
  readonly counts: readonly number[];
  /** Of the current match; absent when there is none. */
  readonly page?: number;
  readonly at?: number;
}

/** A box that finds words in the document: Enter goes on, Shift+Enter goes back. */
export function PdfSearch(props: {
  readonly pdf: PDFDocumentProxy;
  readonly onFound: (found: Found) => void;
}) {
  const { pdf, onFound } = props;
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const [counts, setCounts] = useState<readonly number[]>([]);
  /** Read once, at the first search: most documents are only looked through. */
  const text = useRef<Promise<string[]>>(undefined);
  useEffect(() => {
    if (query === "") return;
    let isOpen = true;
    text.current ??= textOfPages(pdf);
    // A document whose text cannot be read has nothing to find.
    text.current.then(
      (pages) => {
        if (isOpen) setCounts(matchesIn(pages, query));
      },
      () => {},
    );
    return () => {
      isOpen = false;
    };
  }, [pdf, query]);
  const total = query === "" ? 0 : counts.reduce((sum, each) => sum + each, 0);
  const now = total === 0 ? 0 : ((index % total) + total) % total;
  const place = total === 0 ? undefined : placeOf(counts, now);
  const page = place?.page;
  const at = place?.at;
  useEffect(() => {
    onFound({
      query,
      counts,
      ...(page === undefined || at === undefined ? {} : { page, at }),
    });
  }, [query, counts, page, at, onFound]);
  return (
    <div className={styles["search"]} role="search">
      <input
        type="search"
        aria-label="Find in document"
        placeholder="Find in document"
        value={query}
        maxLength={200}
        onChange={(event) => {
          setQuery(event.target.value);
          setIndex(0);
          setCounts([]);
        }}
        onKeyDown={(event) => {
          if (event.key !== "Enter") return;
          event.preventDefault();
          setIndex(now + (event.shiftKey ? -1 : 1));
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
          setIndex(now - 1);
        }}
      >
        Previous
      </button>
      <button
        type="button"
        disabled={total === 0}
        onClick={() => {
          setIndex(now + 1);
        }}
      >
        Next
      </button>
    </div>
  );
}
