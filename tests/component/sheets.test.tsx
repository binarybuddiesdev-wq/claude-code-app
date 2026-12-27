import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { XlsxSheets } from "../../src/renderer/features/composer/XlsxSheets";
import { xlsxFile } from "../support/documents";

afterEach(cleanup);

describe("an Excel preview (F41, S47)", () => {
  it("shows each sheet as a table, formatted, with its formulas", async () => {
    const user = userEvent.setup();
    const bytes = await xlsxFile({
      Prices: [
        ["Item", "Price"],
        ["<b>tea</b>", { value: 3, format: 164 }],
        ["Total", { formula: "SUM(B2:B2)" }],
        ["Count", { value: 1234.5, format: 3 }],
        ["On", { value: 46383, format: 14 }],
      ],
      Rates: [[{ value: 0.2, format: 10 }]],
    });
    render(<XlsxSheets bytes={bytes} onFail={() => {}} />);

    const table = await screen.findByRole("table");
    expect(table.textContent).toContain("£3.00");
    expect(table.textContent).toContain("=SUM(B2:B2)");
    expect(table.textContent).toContain("1,235");
    expect(table.textContent).toContain("2026-12-27");
    // Text only, whatever a cell holds (S10).
    expect(screen.getByText("<b>tea</b>")).not.toBeNull();

    await user.click(screen.getByRole("tab", { name: "Rates" }));
    expect(screen.getByRole("table").textContent).toContain("20.00%");
  });

  it("shows only the start of a long sheet, and says so", async () => {
    const rows = Array.from({ length: 501 }, (_, at) => [at]);
    render(
      <XlsxSheets bytes={await xlsxFile({ a: rows })} onFail={() => {}} />,
    );

    await screen.findByRole("table");
    expect(screen.getAllByRole("row")).toHaveLength(500);
    expect(screen.getByText("Only the start is shown.")).not.toBeNull();
  });

  it("reports a file it cannot read", async () => {
    const onFail = vi.fn();
    render(
      <XlsxSheets
        bytes={new Uint8Array([0x50, 0x4b, 3, 4, 9, 9, 9, 9])}
        onFail={onFail}
      />,
    );

    await vi.waitFor(() => {
      expect(onFail).toHaveBeenCalled();
    });
  });
});
