// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Attachments } from "../../src/renderer/features/composer/Attachments";
import type { Attachment } from "../../src/shared/chat";

afterEach(cleanup);

const file = (name: string, part: Partial<Attachment> = {}): Attachment => ({
  attachmentId: name,
  name,
  kind: "file",
  size: 30,
  ...part,
});

describe("attachment tiles (F7, as the desktop app shows them)", () => {
  const text = (item: Attachment) => {
    render(<Attachments items={[item]} />);
    return screen.getByRole("listitem").textContent;
  };

  it("shows the kind, the name without its ending and the lines", () => {
    expect(text(file("note.txt", { lines: 1 }))).toBe("TXTnote1 line");
  });

  it("shows the size when there are no lines", () => {
    expect(text(file("data.csv"))).toBe("CSVdata30 bytes");
  });

  it("keeps the end of a long name apart, so the tile can cut the middle", () => {
    const name = "a-rather-long-report-name-for-testing.md";

    expect(text(file(name, { lines: 240 }))).toBe(
      "MDa-rather-long-report-name-for-testing240 lines",
    );
    expect(screen.getByText("testing")).toBeDefined();
    expect(screen.getByRole("listitem").title).toBe(name);
  });

  it.each([
    [30, "30 bytes"],
    [21_900, "21.9 kB"],
    [5_600_000, "5.6 MB"],
  ])("writes %d as %s", (bytes, shown) => {
    expect(text(file("d.docx", { size: bytes }))).toBe(`DOCXd${shown}`);
  });

  it("copes with a name that has no ending", () => {
    expect(text(file("Makefile", { lines: 3 }))).toBe("FILEMakefile3 lines");
  });
});
