import { read, utils, type CellObject } from "xlsx";

// S47: enough to read; a whole workbook as a table would freeze the window.
const MAX_SHEETS = 20;
const MAX_ROWS = 500;
const MAX_COLUMNS = 50;
// One long text shared by every cell would be hundreds of megabytes to lay out.
const MAX_CHARACTERS = 1000;
// Over all sheets, as the cells together are what is copied to the window and laid out.
const MAX_ALL_CHARACTERS = 2_000_000;
// Excel's own limit for a sheet's name, which a crafted file need not keep.
const MAX_NAME = 31;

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
  let left = MAX_ALL_CHARACTERS;
  return book.SheetNames.slice(0, MAX_SHEETS).map((fullName) => {
    const sheet = book.Sheets[fullName];
    const name = fullName.slice(0, MAX_NAME);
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
    const rows = whole.map((row) =>
      row.map((text) => {
        const kept = text.slice(0, Math.min(MAX_CHARACTERS, left));
        left -= kept.length;
        return kept;
      }),
    );
    const isShortened = whole.some((row, r) =>
      row.some((text, c) => text !== rows[r]?.[c]),
    );
    return {
      name,
      rows,
      isCut: isShortened || last.r + 1 > MAX_ROWS || last.c + 1 > MAX_COLUMNS,
    };
  });
}
