import {
  mkdirSync,
  mkdtempSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createWorkspace } from "../../../../src/main/store/workspace";

let root: string;
let documents: string;
let path: string;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "workspace-"));
  documents = join(root, "Documents");
  path = join(documents, "Claude Code App");
});
afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

const workspace = () =>
  createWorkspace(() => documents, join(root, "data", "workspace.json"));

const REFUSED = { ok: false, error: { code: "FOLDER_NOT_TRUSTED" } };

describe("createWorkspace", () => {
  it("creates the app's folder under Documents (F1)", async () => {
    expect(await workspace().ensure()).toEqual({ ok: true, value: path });
    expect(statSync(path).isDirectory()).toBe(true);
  });

  it("answers several askers at once", async () => {
    const shared = workspace();

    const all = await Promise.all(
      Array.from({ length: 20 }, () => shared.ensure()),
    );

    expect(all).toEqual(Array(20).fill({ ok: true, value: path }));
  });

  it("keeps using the folder it made once it holds files", async () => {
    await workspace().ensure();
    mkdirSync(join(path, ".claude"));

    expect(await workspace().ensure()).toEqual({ ok: true, value: path });
  });

  it("takes over an empty folder, which can run nothing", async () => {
    mkdirSync(path, { recursive: true });

    expect((await workspace().ensure()).ok).toBe(true);
  });

  it("refuses a folder with content that it did not make (S29)", async () => {
    mkdirSync(join(path, ".claude"), { recursive: true });

    expect(await workspace().ensure()).toMatchObject(REFUSED);
  });

  it("refuses a link that leads elsewhere, even after making the folder (S29)", async () => {
    await workspace().ensure();
    rmSync(path, { recursive: true });
    mkdirSync(join(root, "elsewhere"));
    symlinkSync(join(root, "elsewhere"), path, "junction");

    expect(await workspace().ensure()).toMatchObject(REFUSED);
  });

  it("reports IO_ERROR when the folder cannot be made", async () => {
    mkdirSync(documents);
    writeFileSync(path, "");

    expect(await workspace().ensure()).toMatchObject({
      ok: false,
      error: { code: "IO_ERROR" },
    });
  });
});
