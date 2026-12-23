import { DEFAULT_PREFERENCES } from "../../../../src/shared/preferences";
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
    expect(await new FileSettingsStore(file).get()).toMatchObject({
      mode: "auto",
    });

    await new FileSettingsStore(file).setMode("manual");

    expect(await new FileSettingsStore(file).get()).toMatchObject({
      mode: "manual",
    });
  });

  it("remembers the model without losing the mode (F10)", async () => {
    const store = new FileSettingsStore(file);
    expect(await store.get()).toMatchObject({ model: "default" });

    await store.setMode("manual");
    await store.setModel("haiku");

    expect(await new FileSettingsStore(file).get()).toMatchObject({
      model: "haiku",
    });
    expect(await new FileSettingsStore(file).get()).toMatchObject({
      mode: "manual",
    });
  });

  it("keeps a preference and leaves the others (F13)", async () => {
    const store = new FileSettingsStore(file);

    await store.setPreferences({ name: "Sam", textSize: "large" });
    await store.setPreferences({ isNotifyingReplies: false });

    expect(await new FileSettingsStore(file).get()).toMatchObject({
      name: "Sam",
      textSize: "large",
      isNotifyingReplies: false,
      sendKey: "enter",
      mode: "auto",
    });
  });

  it("loses neither of two changes made together", async () => {
    const store = new FileSettingsStore(file);

    const writes = [store.setMode("manual"), store.setModel("haiku")];

    // A read asked for after them sees both, so no chat starts on a stale mode.
    expect(await store.get()).toEqual({
      ...DEFAULT_PREFERENCES,
      theme: "system",
      mode: "manual",
      model: "haiku",
      effort: "default",
    });
    expect((await Promise.all(writes)).every((each) => each.ok)).toBe(true);
  });

  it("remembers the effort (F10)", async () => {
    await new FileSettingsStore(file).setEffort("high");

    expect(await new FileSettingsStore(file).get()).toMatchObject({
      effort: "high",
    });
  });

  it.each(["not json", '{"mode":"bypassPermissions"}'])(
    "asks about everything when the file says %s",
    async (content) => {
      writeFileSync(file, content);

      expect(await new FileSettingsStore(file).get()).toMatchObject({
        mode: "manual",
      });
    },
  );
});

describe("the theme (F11)", () => {
  it("matches the system until one is chosen", async () => {
    expect(await new FileSettingsStore(file).get()).toMatchObject({
      theme: "system",
    });

    await new FileSettingsStore(file).setTheme("dark");

    expect(await new FileSettingsStore(file).get()).toMatchObject({
      theme: "dark",
      mode: "auto",
    });
  });
});
