import { useEffect, useState } from "react";
import type { CellObject } from "xlsx";
import styles from "./preview.module.css";

// S47: enough to read; a whole workbook as a table would freeze the window.
const MAX_SHEETS = 20;
const MAX_ROWS = 500;
const MAX_COLUMNS = 50;

interface Sheet {
  readonly name: string;
  readonly rows: readonly (readonly string[])[];
  readonly isCut: boolean;
}

/** Loaded on first use. Values only, drawn as text: nothing is run or fetched. */
async function sheetsOf(bytes: Uint8Array): Promise<Sheet[]> {
  const { read, utils } = await import("xlsx");
  const book = read(bytes, {
    type: "array",
    dense: true,
    // A formula with no value stored, as scripts write them, is kept.
    sheetStubs: true,
    dateNF: "yyyy-mm-dd",
    // One more than shown, to know whether there is more.
    sheetRows: MAX_ROWS + 1,
    sheets: [...Array(MAX_SHEETS).keys()],
  });
  return book.SheetNames.slice(0, MAX_SHEETS).map((name) => {
    const sheet = book.Sheets[name];
    const shown = sheet?.["!ref"];
    if (sheet === undefined || shown === undefined) {
      return { name, rows: [], isCut: false };
    }
    const { e: last } = utils.decode_range(shown);
    const cells: readonly (readonly (CellObject | undefined)[] | undefined)[] =
      sheet["!data"] ?? [];
    const rows = Array.from(
      { length: Math.min(last.r + 1, MAX_ROWS) },
      (_, r) =>
        Array.from({ length: Math.min(last.c + 1, MAX_COLUMNS) }, (_, c) => {
          const cell = cells[r]?.[c];
          if (cell === undefined) return "";
          // A formula with no value stored is a stub.
          if (cell.t === "z") return cell.f === undefined ? "" : `=${cell.f}`;
          // Formatted as Excel would show it.
          return cell.w ?? (typeof cell.v === "string" ? cell.v : "");
        }),
    );
    return {
      name,
      rows,
      isCut: last.r + 1 > MAX_ROWS || last.c + 1 > MAX_COLUMNS,
    };
  });
}

/** An Excel file's sheets as tables, one at a time (F41). */
export function XlsxSheets(props: {
  readonly bytes: Uint8Array;
  readonly onFail: () => void;
}) {
  const { bytes, onFail } = props;
  const [sheets, setSheets] = useState<readonly Sheet[]>();
  const [at, setAt] = useState(0);
  useEffect(() => {
    let isOpen = true;
    sheetsOf(bytes)
      .then((found) => {
        if (isOpen) setSheets(found);
      })
      .catch(() => {
        if (isOpen) onFail();
      });
    return () => {
      isOpen = false;
    };
  }, [bytes, onFail]);
  const sheet = sheets?.[at];
  if (sheets === undefined || sheet === undefined) return null;
  return (
    <>
      <div role="tablist" aria-label="Sheets" className={styles["tabs"]}>
        {sheets.map((each, index) => (
          <button
            key={each.name}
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
