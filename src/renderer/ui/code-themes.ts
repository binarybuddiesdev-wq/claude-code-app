import type { Preferences } from "../../shared/preferences";

export interface CodeTheme {
  readonly label: string;
  readonly bg: string;
  readonly text: string;
  readonly keyword: string;
  readonly string: string;
  readonly number: string;
  readonly add: string;
  readonly del: string;
}

export const LIGHT_THEMES: Readonly<
  Record<Preferences["codeThemeLight"], CodeTheme>
> = {
  app: {
    label: "App Light",
    bg: "#f5f4ee",
    text: "#141413",
    keyword: "#8a3b9c",
    string: "#2f6f3e",
    number: "#9a5200",
    add: "#e3f2e1",
    del: "#fbe4e2",
  },
  github: {
    label: "GitHub Light",
    bg: "#ffffff",
    text: "#1f2328",
    keyword: "#cf222e",
    string: "#0a3069",
    number: "#0550ae",
    add: "#dafbe1",
    del: "#ffebe9",
  },
  solarized: {
    label: "Solarized Light",
    bg: "#fdf6e3",
    text: "#073642",
    keyword: "#5f6f00",
    string: "#1a6e68",
    number: "#a8366b",
    add: "#eaf0cd",
    del: "#f9e0d2",
  },
};

export const DARK_THEMES: Readonly<
  Record<Preferences["codeThemeDark"], CodeTheme>
> = {
  app: {
    label: "App Dark",
    bg: "#1f1f1f",
    text: "#f2f2f2",
    keyword: "#d19ae0",
    string: "#8fcf9b",
    number: "#e0a96d",
    add: "#1e3a24",
    del: "#45201f",
  },
  github: {
    label: "GitHub Dark",
    bg: "#0d1117",
    text: "#e6edf3",
    keyword: "#ff7b72",
    string: "#a5d6ff",
    number: "#79c0ff",
    add: "#12351f",
    del: "#3c1618",
  },
  one: {
    label: "One Dark",
    bg: "#282c34",
    text: "#abb2bf",
    keyword: "#c678dd",
    string: "#98c379",
    number: "#d19a66",
    add: "#2f4034",
    del: "#4a2d31",
  },
};

const VARIABLES = [
  ["--bg-code", "bg"],
  ["--syntax-keyword", "keyword"],
  ["--syntax-string", "string"],
  ["--syntax-number", "number"],
  ["--diff-add-bg", "add"],
  ["--diff-del-bg", "del"],
] as const;

/** `light-dark()` lets the pair follow the window's theme by itself. */
export function applyCodeThemes(
  style: CSSStyleDeclaration,
  light: CodeTheme,
  dark: CodeTheme,
): void {
  for (const [variable, key] of VARIABLES) {
    style.setProperty(variable, `light-dark(${light[key]}, ${dark[key]})`);
  }
}
