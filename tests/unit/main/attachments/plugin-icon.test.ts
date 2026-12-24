import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { readPluginIcon } from "../../../../src/main/attachments/plugin-icon";

const PNG = Buffer.from("\x89PNG\r\n\x1a\n....", "latin1");

function plugin(files: Readonly<Record<string, Buffer>>) {
  const folder = mkdtempSync(join(tmpdir(), "plugin-"));
  for (const [name, bytes] of Object.entries(files)) {
    mkdirSync(join(folder, name, ".."), { recursive: true });
    writeFileSync(join(folder, name), bytes);
  }
  return folder;
}

describe("a plugin's own icon (F20)", () => {
  it("is read as a data address", async () => {
    const folder = plugin({ ".claude-plugin/icon.png": PNG });

    expect(await readPluginIcon(folder)).toBe(
      `data:image/png;base64,${PNG.toString("base64")}`,
    );
  });

  it("skips a file that is not an image, and one too large", async () => {
    const folder = plugin({
      ".claude-plugin/icon.png": Buffer.from("<html>"),
      ".assets/logo.png": Buffer.concat([PNG, Buffer.alloc(600_000)]),
      "assets/logo.svg": Buffer.from("<svg/>"),
    });

    expect(await readPluginIcon(folder)).toMatch(/^data:image\/svg\+xml;/);
  });

  it("is nothing when the plugin ships none", async () => {
    expect(await readPluginIcon(plugin({}))).toBeUndefined();
  });
});
