import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync("src/renderer/styles/tokens.css", "utf8");
const [light = "", dark = ""] = css.split("prefers-color-scheme: dark");

const colour = (theme: string, token: string) =>
  new RegExp(`--${token}: (#[0-9a-f]{6})`).exec(theme)?.[1] ?? "";

/** WCAG 2 relative luminance of `#rrggbb`. */
function luminance(hex: string): number {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((at) => {
    const value = Number.parseInt(hex.slice(at, at + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [high = 0, low = 0] = [luminance(a), luminance(b)].toSorted(
    (x, y) => y - x,
  );
  return (high + 0.05) / (low + 0.05);
}

const PAIRS = [
  ["text", "bg-app"],
  ["text", "bg-sidebar"],
  ["text", "bg-input"],
  ["text", "bg-user-bubble"],
  ["text", "bg-code"],
  ["text", "diff-add-bg"],
  ["text", "diff-del-bg"],
  ["text-muted", "bg-app"],
  ["text-muted", "bg-sidebar"],
  ["text-muted", "bg-input"],
  ["text-muted", "bg-code"],
  ["danger", "bg-app"],
  ["added", "bg-app"],
  ["on-accent", "accent-fill"],
] as const;

describe.each([
  ["light", light],
  ["dark", light + dark],
])("contrast in the %s theme (WCAG AA, 05 §7)", (_name, theme) => {
  // The dark block only overrides, so the last value of a token is the one in use.
  const value = (token: string) => {
    const all = [
      ...theme.matchAll(new RegExp(`--${token}: (#[0-9a-f]{6})`, "g")),
    ];
    return all.at(-1)?.[1] ?? colour(theme, token);
  };

  it.each(PAIRS)("%s on %s", (text, background) => {
    expect(contrast(value(text), value(background))).toBeGreaterThanOrEqual(
      4.5,
    );
  });
});
