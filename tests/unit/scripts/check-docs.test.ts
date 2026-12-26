import { describe, expect, it } from "vitest";
import { readRepository, staleDocs } from "../../../scripts/check-docs.mjs";

const fine = {
  documents: {
    "CLAUDE.md":
      "| test | `testing` |\n| code | `developer` (with `testing`) |",
    "docs/01-SPEC.md": "### F1 · Folders\n### F2 · Chat",
    "docs/TEST-MAP.md": "| F1, F2 | unit |",
    "docs/a.md": "See `src/a.ts`, `docs/phase-N.md`.",
  },
  skills: ["testing", "developer"],
  tests: 'describe("folders (F1)")',
  exists: (path: string) => path === "src/a.ts",
};
const withDocument = (path: string, text: string) => ({
  ...fine,
  documents: { ...fine.documents, [path]: text },
});

describe("staleDocs", () => {
  it("finds nothing wrong in this repository", () => {
    expect(staleDocs(readRepository())).toEqual([]);
  });

  it("accepts a path git leaves out, which another checkout does not have", () => {
    const { exists } = readRepository();

    // The owner's private captures: named in documents, never committed.
    expect(exists("docs/reference/screenshots/never-made/")).toBe(true);
    expect(exists("src/never-made.ts")).toBe(false);
  });

  it("accepts documents that match", () => {
    expect(staleDocs(fine)).toEqual([]);
  });

  it("names a file that is gone", () => {
    expect(
      staleDocs(withDocument("docs/a.md", "`src/gone.ts` `chat/gone.tsx`")),
    ).toEqual([
      "docs/a.md: src/gone.ts does not exist",
      "docs/a.md: chat/gone.tsx does not exist",
    ]);
  });

  it("names a feature with no test row, F1 not being F10", () => {
    expect(staleDocs(withDocument("docs/TEST-MAP.md", "| F10, F2 |"))).toEqual([
      "docs/TEST-MAP.md: no row for F1",
    ]);
  });

  it("names a row that says no test when one names the feature", () => {
    const rows = "| F1 | none yet: Phase 5 |\n| F2 | none yet: Phase 8 |";

    expect(staleDocs(withDocument("docs/TEST-MAP.md", rows))).toEqual([
      "docs/TEST-MAP.md: F1 says none yet, but a test names it",
    ]);
  });

  it("refuses a line number, which moves with the code", () => {
    expect(staleDocs(withDocument("docs/a.md", "`src/a.ts:12`"))).toEqual([
      "docs/a.md: remove the line number from src/a.ts:12",
    ]);
  });

  it("compares the skills with the table in both directions", () => {
    expect(staleDocs({ ...fine, skills: ["testing", "new-one"] })).toEqual([
      "CLAUDE.md: the skill new-one is not in the table",
      "CLAUDE.md: there is no skill developer",
    ]);
  });
});
