import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { bundledPython } from "../../../../src/main/platform/bundled-python";

const where = { resourcesPath: "R", appPath: "A" };

describe("the app's own Python (F41, S50)", () => {
  it("is beside the installed app", () => {
    const found = bundledPython({ ...where, isPackaged: true }, () => true);

    expect(found).toBe(join("R", "python", "python.exe"));
  });

  it("is in vendor/ while developing", () => {
    const found = bundledPython({ ...where, isPackaged: false }, () => true);

    expect(found).toBe(join("A", "vendor", "python", "python.exe"));
  });

  it("is none when it was not built", () => {
    expect(
      bundledPython({ ...where, isPackaged: false }, () => false),
    ).toBeUndefined();
  });
});
