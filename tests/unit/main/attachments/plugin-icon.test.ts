import { mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { readPluginIcon } from "../../../../src/main/attachments/plugin-icon";

/** Only the header: the reader looks no further. */
function png(side: number) {
  const header = Buffer.from("\x89PNG\r\n\x1a\n....IHDR", "latin1");
  const size = Buffer.alloc(8);
  size.writeUInt32BE(side, 0);
  size.writeUInt32BE(side, 4);
  return Buffer.concat([header, size]);
}
const PNG = png(64);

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

  it("skips what is not a PNG, too large a file and too large a picture", async () => {
    const folder = plugin({
      ".claude-plugin/icon.png": Buffer.from("<html>"),
      ".assets/logo.png": Buffer.concat([PNG, Buffer.alloc(600_000)]),
      "assets/app-icon.png": png(30_000),
    });

    expect(await readPluginIcon(folder)).toBeUndefined();
  });

  it("does not follow a junction out of the plugin", async () => {
    const elsewhere = plugin({ "logo.png": PNG });
    const folder = plugin({});
    symlinkSync(elsewhere, join(folder, "assets"), "junction");

    expect(await readPluginIcon(folder)).toBeUndefined();
  });

  it("does not look in a network folder", async () => {
    expect(await readPluginIcon("\\\\server\\share")).toBeUndefined();
  });

  it("is nothing when the plugin ships none", async () => {
    expect(await readPluginIcon(plugin({}))).toBeUndefined();
  });
});
