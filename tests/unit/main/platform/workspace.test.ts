import { mkdtempSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createWorkspace } from "../../../../src/main/platform/workspace";

let documents: string;
beforeEach(() => {
  documents = mkdtempSync(join(tmpdir(), "docs-"));
});
afterEach(() => {
  rmSync(documents, { recursive: true, force: true });
});

describe("createWorkspace", () => {
  it("creates the app's folder under Documents, and reuses it (F1)", async () => {
    const workspace = createWorkspace(() => documents);
    const path = join(documents, "Claude Code App");

    expect(await workspace.ensure()).toEqual({ ok: true, value: path });
    expect(await workspace.ensure()).toEqual({ ok: true, value: path });
    expect(statSync(path).isDirectory()).toBe(true);
  });

  it("reports IO_ERROR when the folder cannot be made", async () => {
    writeFileSync(join(documents, "Claude Code App"), "");

    expect(await createWorkspace(() => documents).ensure()).toMatchObject({
      ok: false,
      error: { code: "IO_ERROR" },
    });
  });
});
