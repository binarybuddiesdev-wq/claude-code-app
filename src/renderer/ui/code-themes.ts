import type { Preferences } from "../../shared/preferences";

export interface CodeTheme {
  readonly label: string;
  readonly bg: string;
  readonly text: string;
  readonly keyword: string;
  readonly string: string;
  readonly number: string;
  readonly type: string;
  readonly function: string;
  readonly property: string;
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
    number: "#0a6c8f",
    type: "#9a5200",
    function: "#2a5fd0",
    property: "#b53333",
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
    type: "#953800",
    function: "#8250df",
    property: "#116329",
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
    type: "#7a5c00",
    function: "#1f6fad",
    property: "#b0421b",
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
    keyword: "#c678dd",
    string: "#98c379",
    number: "#56b6c2",
    type: "#d19a66",
    function: "#61afef",
    property: "#e06c75",
    add: "#223321",
    del: "#442327",
  },
  github: {
    label: "GitHub Dark",
    bg: "#0d1117",
    text: "#e6edf3",
    keyword: "#ff7b72",
    string: "#a5d6ff",
    number: "#79c0ff",
    type: "#ffa657",
    function: "#d2a8ff",
    property: "#7ee787",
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
    type: "#e5c07b",
    function: "#61afef",
    property: "#e06c75",
    add: "#2f4034",
    del: "#4a2d31",
  },
};

const VARIABLES = [
  ["--bg-code", "bg"],
  ["--syntax-keyword", "keyword"],
  ["--syntax-string", "string"],
  ["--syntax-number", "number"],
  ["--syntax-type", "type"],
  ["--syntax-function", "function"],
  ["--syntax-property", "property"],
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
