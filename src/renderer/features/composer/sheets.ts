import { read, utils, type CellObject } from "xlsx";

// S47: enough to read; a whole workbook as a table would freeze the window.
const MAX_SHEETS = 20;
const MAX_ROWS = 500;
const MAX_COLUMNS = 50;
// One long text shared by every cell would be hundreds of megabytes to lay out.
const MAX_CHARACTERS = 1000;

export interface Sheet {
  readonly name: string;
  readonly rows: readonly (readonly string[])[];
  readonly isCut: boolean;
}

function textOf(cell: CellObject | undefined): string {
  if (cell === undefined) return "";
  // A formula with no value stored is a stub.
  if (cell.t === "z") return cell.f === undefined ? "" : `=${cell.f}`;
  // Formatted as Excel would show it.
  return cell.w ?? (typeof cell.v === "string" ? cell.v : "");
}

/** Values only, drawn as text: nothing is run or fetched. */
export function sheetsOf(bytes: Uint8Array): Sheet[] {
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
    const whole = Array.from(
      { length: Math.min(last.r + 1, MAX_ROWS) },
      (_, r) =>
        Array.from({ length: Math.min(last.c + 1, MAX_COLUMNS) }, (_, c) =>
          textOf(cells[r]?.[c]),
        ),
    );
    const isLong = whole.some((row) =>
      row.some((text) => text.length > MAX_CHARACTERS),
    );
    const rows = whole.map((row) =>
      row.map((text) => text.slice(0, MAX_CHARACTERS)),
    );
    return {
      name,
      rows,
      isCut: isLong || last.r + 1 > MAX_ROWS || last.c + 1 > MAX_COLUMNS,
    };
  });
}
