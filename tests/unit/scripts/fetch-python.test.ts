import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  isAsPinned,
  pathsFor,
  targetOf,
} from "../../../scripts/fetch-python.mjs";

const root = resolve("vendor-test");

describe("building the app's Python (S50)", () => {
  it("accepts only the pinned bytes", () => {
    const bytes = new TextEncoder().encode("abc");
    const sha256 =
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad";

    expect(isAsPinned(bytes, sha256)).toBe(true);
    expect(isAsPinned(new TextEncoder().encode("abd"), sha256)).toBe(false);
  });

  it("keeps every unpacked file inside its folder", () => {
    expect(targetOf(root, "docx/api.py")).toBe(join(root, "docx", "api.py"));
    expect(targetOf(root, "../evil.py")).toBeUndefined();
    expect(targetOf(root, "C:/evil.py")).toBeUndefined();
    // A wheel's scripts and data need an installer; the libraries do not use them.
    expect(targetOf(root, "a-1.data/scripts/a.py")).toBeUndefined();
    expect(targetOf(root, "docx/")).toBeUndefined();
  });

  it("lists the libraries' folder where Python looks, once", () => {
    const paths = pathsFor("python314.zip\n.\n\n# import site\n");

    expect(paths).toContain("python314.zip\n.\nLib/site-packages\n");
    expect(pathsFor(paths)).toBe(paths);
  });
});
