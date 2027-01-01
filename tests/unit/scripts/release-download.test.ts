import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (file: string) => readFileSync(file, "utf8");
const stableName = "Claude-Code-App-Setup.exe";

describe("the README's download link", () => {
  it("names the newest published release's installer", () => {
    expect(read("README.md")).toContain(
      `/releases/latest/download/${stableName}`,
    );
  });

  it("names a file the release workflow makes, listed in the checksums", () => {
    const workflow = read(".github/workflows/release.yml");
    const copy = workflow.indexOf(
      `cp release/Claude-Code-App-Setup-*.exe release/${stableName}`,
    );
    expect(copy).toBeGreaterThan(-1);
    expect(workflow.indexOf("sha256sum -- *.exe")).toBeGreaterThan(copy);
    expect(workflow).toContain("release/*.exe");
  });
});
