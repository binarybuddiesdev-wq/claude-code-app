// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { withPlainCategories } from "../../../src/renderer/features/composer/chart-labels";

const C = "http://schemas.openxmlformats.org/drawingml/2006/chart";

const chart = (category: string) =>
  `<c:chartSpace xmlns:c="${C}"><c:ser><c:cat>${category}</c:cat></c:ser></c:chartSpace>`;

const point = (index: number, text: string) =>
  `<c:pt idx="${String(index)}"><c:v>${text}</c:v></c:pt>`;

const TWO_LEVELS = chart(
  `<c:multiLvlStrRef><c:f>s</c:f><c:multiLvlStrCache><c:ptCount val="4"/>` +
    `<c:lvl>${point(0, "UK")}${point(1, "FR")}${point(2, "IN")}${point(3, "&lt;JP&gt;")}</c:lvl>` +
    `<c:lvl>${point(0, "Europe")}${point(2, "Asia")}</c:lvl>` +
    `</c:multiLvlStrCache></c:multiLvlStrRef>`,
);

function labels(xml: string): string[] {
  const parsed = new DOMParser().parseFromString(xml, "application/xml");
  const list = parsed.getElementsByTagNameNS(C, "strLit").item(0);
  return Array.from(list?.children ?? [])
    .filter((each) => each.localName === "pt")
    .map((each) => each.textContent);
}

describe("category labels of a slide chart (S47)", () => {
  it("gives two levels as one, the group named under its first", () => {
    expect(labels(withPlainCategories(TWO_LEVELS))).toEqual([
      "UK\nEurope",
      "FR",
      "IN\nAsia",
      "<JP>",
    ]);
  });

  it("leaves a plain chart exactly as it was", () => {
    const plain = chart(`<c:strLit>${point(0, "North")}</c:strLit>`);

    expect(withPlainCategories(plain)).toBe(plain);
  });

  it("leaves what is not XML as it was", () => {
    expect(withPlainCategories("<multiLvlStrRef")).toBe("<multiLvlStrRef");
  });

  const levels = (body: string) =>
    chart(
      `<c:multiLvlStrRef><c:multiLvlStrCache>${body}</c:multiLvlStrCache></c:multiLvlStrRef>`,
    );

  it("skips places no chart has, however they are numbered", () => {
    const points = [point(1, "B"), point(4_000_000_000, "far"), point(-1, "n")];

    const plain = withPlainCategories(
      levels(`<c:lvl>${points.join("")}</c:lvl>`),
    );

    expect(labels(plain)).toEqual(["B"]);
  });

  it("stays quick when one place is listed very often", () => {
    const many = point(0, "a").repeat(100_000);

    const [label] = labels(
      withPlainCategories(levels(`<c:lvl>${many}</c:lvl>`)),
    );

    expect(label).toBe("a");
  });

  it("reads no level inside a level, and no more than a few", () => {
    const nested = `<c:lvl>${point(0, "top")}<c:lvl>${point(0, "deep")}</c:lvl></c:lvl>`;
    const extra = `<c:lvl>${point(0, "x".repeat(1_000))}</c:lvl>`.repeat(50);

    const [label] = labels(withPlainCategories(levels(nested + extra)));

    expect(label?.startsWith("top\n")).toBe(true);
    expect(label).not.toContain("deep");
    expect(label?.length).toBeLessThanOrEqual(8 * 201);
  });

  it("does not fail on a chart without a namespace", () => {
    const bare =
      '<ser><multiLvlStrRef><multiLvlStrCache><lvl><pt idx="0"><v>A</v></pt></lvl></multiLvlStrCache></multiLvlStrRef></ser>';

    expect(labels(withPlainCategories(bare))).toEqual(["A"]);
  });

  it("never copies the file's own prefix into what it makes", () => {
    const prefix = "a".repeat(1_000);
    const points = Array.from({ length: 1_000 }, (_, i) => point(i, "")).join(
      "",
    );
    const long = levels(`<c:lvl>${points}</c:lvl>`)
      .replace("<c:chartSpace ", `<c:chartSpace xmlns:${prefix}="${C}" `)
      .replaceAll("c:multiLvlStrRef", `${prefix}:multiLvlStrRef`);

    expect(withPlainCategories(long).length).toBeLessThan(long.length * 3);
  });

  // Chromium copied the long one without this; jsdom never does, so this only holds the
  // size. Measured in the app when written.
  it("binds its own prefix when the file binds only another to the namespace", () => {
    const prefix = "a".repeat(1_000);
    const refs = `<${prefix}:multiLvlStrRef/>`.repeat(100);
    const only = `<${prefix}:chartSpace xmlns:${prefix}="${C}">${refs}</${prefix}:chartSpace>`;

    expect(withPlainCategories(only).length).toBeLessThan(only.length * 3);
  });
});
