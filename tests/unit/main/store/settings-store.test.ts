import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { FileSettingsStore } from "../../../../src/main/store/settings-store";

let root: string;
let file: string;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "settings-"));
  file = join(root, "settings.json");
});
afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

describe("FileSettingsStore", () => {
  it("starts in auto and remembers the choice (F5)", async () => {
    expect(await new FileSettingsStore(file).getMode()).toBe("auto");

    await new FileSettingsStore(file).setMode("manual");

    expect(await new FileSettingsStore(file).getMode()).toBe("manual");
  });

  it("remembers the model without losing the mode (F10)", async () => {
    const store = new FileSettingsStore(file);
    expect(await store.getModel()).toBe("default");

    await store.setMode("manual");
    await store.setModel("haiku");

    expect(await new FileSettingsStore(file).getModel()).toBe("haiku");
    expect(await new FileSettingsStore(file).getMode()).toBe("manual");
  });

  it.each(["not json", '{"mode":"bypassPermissions"}'])(
    "asks about everything when the file says %s",
    async (content) => {
      writeFileSync(file, content);

      expect(await new FileSettingsStore(file).getMode()).toBe("manual");
    },
  );
});
