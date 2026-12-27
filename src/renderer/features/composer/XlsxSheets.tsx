import { useEffect, useState } from "react";
import styles from "./preview.module.css";
import { readSheets } from "./read-sheets";
import type { Sheet } from "./sheets";

/** An Excel file's sheets as tables, one at a time (F41). */
export function XlsxSheets(props: {
  readonly bytes: Uint8Array;
  readonly onFail: () => void;
  /** Replaced in tests, which have no workers. */
  readonly read?: typeof readSheets;
}) {
  const { bytes, onFail, read = readSheets } = props;
  const [sheets, setSheets] = useState<readonly Sheet[]>();
  const [at, setAt] = useState(0);
  useEffect(() => {
    let isOpen = true;
    const { done, stop } = read(bytes);
    done
      .then((found) => {
        if (isOpen) setSheets(found);
      })
      .catch(() => {
        if (isOpen) onFail();
      });
    return () => {
      isOpen = false;
      stop();
    };
  }, [bytes, onFail, read]);
  const sheet = sheets?.[at];
  if (sheets === undefined || sheet === undefined) return null;
  return (
    <>
      <div role="tablist" aria-label="Sheets" className={styles["tabs"]}>
        {sheets.map((each, index) => (
          <button
            // By place: names cut short may be alike.
            key={index}
            type="button"
            role="tab"
            aria-selected={index === at}
            onClick={() => {
              setAt(index);
            }}
          >
            {each.name}
          </button>
        ))}
      </div>
      <div className={styles["sheet"]} tabIndex={0}>
        <table>
          <tbody>
            {sheet.rows.map((row, index) => (
              // Rows and columns have no other name than their place, which is fixed.
              <tr key={index}>
                {row.map((cell, column) => (
                  <td key={column} title={cell === "" ? undefined : cell}>
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {sheet.isCut && (
        <p className={styles["about"]}>Only the start is shown.</p>
      )}
    </>
  );
}
