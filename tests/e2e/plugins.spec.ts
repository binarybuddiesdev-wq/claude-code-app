/** The Plugins page (F20). The end-to-end build makes up what is installed. */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "./fixtures";

const PIXEL = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhWpkIQAAAABJRU5ErkJggg==",
  "base64",
);

test("an installed plugin shows the icon it ships with", async ({
  appPage: page,
  sandbox,
}) => {
  const folder = join(sandbox.userData, "sample-plugin", ".claude-plugin");
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, "icon.png"), PIXEL);

  await page.getByRole("button", { name: "Plugins" }).click();
  await page.getByRole("button", { name: "Refresh" }).click();

  const icon = page.locator("main li img");
  await expect(icon).toBeVisible();
  // Loaded, so the page's content rules allow it.
  await expect
    .poll(() => icon.evaluate((image: HTMLImageElement) => image.naturalWidth))
    .toBe(1);
  // The app is shared with the specs that follow.
  await page.getByRole("button", { name: "New", exact: true }).click();
});

test("the install question belongs to the window, so it cannot hide behind it (S16)", async ({
  appPage: page,
  electronApp,
}) => {
  // The native box cannot be driven; this records its owner and says Cancel.
  await electronApp.evaluate(({ BrowserWindow: windows, dialog }) => {
    const real = dialog.showMessageBox.bind(dialog);
    dialog.showMessageBox = (...args: unknown[]) => {
      dialog.showMessageBox = real;
      const [main] = windows.getAllWindows();
      main?.setTitle(args[0] === main ? "owned" : "loose");
      return Promise.resolve({ response: 1, checkboxChecked: false });
    };
  });

  const isAsked = await page.evaluate(async () => {
    const api: unknown = Reflect.get(window, "claudeCodeApp");
    const plugins: unknown = Reflect.get(Object(api), "plugins");
    const change: unknown = Reflect.get(Object(plugins), "change");
    if (typeof change !== "function") return false;
    await Reflect.apply(change, plugins, [
      { kind: "plugin", action: "install", id: "other@market" },
    ]);
    return true;
  });
  expect(isAsked).toBe(true);

  const title = () =>
    electronApp.evaluate(({ BrowserWindow: windows }) =>
      windows.getAllWindows()[0]?.getTitle(),
    );
  expect(await title()).toBe("owned");
  await electronApp.evaluate(({ BrowserWindow: windows }) => {
    windows.getAllWindows()[0]?.setTitle("Claude Code App");
  });
});
