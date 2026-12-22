import hljs from "highlight.js/lib/core";
import type { LanguageFn } from "highlight.js";

type Loader = () => Promise<{ default: LanguageFn }>;

/** Loaded on demand (02 §2). */
const LOADERS: Readonly<Record<string, Loader>> = {
  bash: () => import("highlight.js/lib/languages/bash"),
  csharp: () => import("highlight.js/lib/languages/csharp"),
  css: () => import("highlight.js/lib/languages/css"),
  diff: () => import("highlight.js/lib/languages/diff"),
  java: () => import("highlight.js/lib/languages/java"),
  javascript: () => import("highlight.js/lib/languages/javascript"),
  json: () => import("highlight.js/lib/languages/json"),
  markdown: () => import("highlight.js/lib/languages/markdown"),
  powershell: () => import("highlight.js/lib/languages/powershell"),
  python: () => import("highlight.js/lib/languages/python"),
  sql: () => import("highlight.js/lib/languages/sql"),
  typescript: () => import("highlight.js/lib/languages/typescript"),
  xml: () => import("highlight.js/lib/languages/xml"),
  yaml: () => import("highlight.js/lib/languages/yaml"),
};

const ALIASES: Readonly<Record<string, string>> = {
  js: "javascript",
  jsx: "javascript",
  ts: "typescript",
  tsx: "typescript",
  py: "python",
  sh: "bash",
  shell: "bash",
  ps1: "powershell",
  cs: "csharp",
  html: "xml",
  yml: "yaml",
  md: "markdown",
};

/** Escaped HTML from highlight.js, or null for a language it has not been given. */
export async function highlight(
  code: string,
  language: string,
): Promise<string | null> {
  const name = ALIASES[language] ?? language;
  if (!Object.hasOwn(LOADERS, name)) return null;
  const load = LOADERS[name];
  if (load === undefined) return null;
  if (hljs.getLanguage(name) === undefined) {
    hljs.registerLanguage(name, (await load()).default);
  }
  return hljs.highlight(code, { language: name }).value;
}
