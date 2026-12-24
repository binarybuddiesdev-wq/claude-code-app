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
