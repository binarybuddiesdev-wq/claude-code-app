const KINDS: Readonly<
  Record<string, { readonly kind: string; readonly program?: string }>
> = {
  docx: { kind: "Document", program: "Word" },
  pdf: { kind: "Document" },
  xlsx: { kind: "Spreadsheet", program: "Excel" },
  csv: { kind: "Spreadsheet", program: "Excel" },
  pptx: { kind: "Presentation", program: "PowerPoint" },
};

/** What a made file's name says it is, and what its "Open" button is called. */
export function describeMade(name: string) {
  const dot = name.lastIndexOf(".");
  const ending = name.slice(dot + 1);
  const found = KINDS[ending.toLowerCase()];
  return {
    title: name.slice(0, dot),
    kind: `${found?.kind ?? "File"} · ${ending.toUpperCase()}`,
    openLabel:
      found?.program === undefined ? "Open" : `Open in ${found.program}`,
  };
}
