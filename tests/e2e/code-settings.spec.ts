/** The Code page's folders, archiving and sign-ins (F15). */
import { expect, test } from "./fixtures";

test("folders can be added and removed, and the other rows work", async ({
  appPage: page,
}) => {
  await page.keyboard.press("Control+,");
  const dialog = page.getByRole("dialog", { name: "Settings" });
  await dialog.getByRole("button", { name: "Code", exact: true }).click();

  await dialog.getByRole("button", { name: "Add folder" }).click();
  const remove = dialog.getByRole("button", { name: "Remove project" });
  await expect(remove).toBeVisible();
  await remove.click();
  await expect(remove).toHaveCount(0);

  const archive = dialog.getByRole("button", {
    name: "Archive inactive sessions",
    exact: true,
  });
  await archive.click();
  await page.getByRole("menuitemradio", { name: "After 30 days" }).click();
  await expect(archive).toContainText("After 30 days");
  await archive.click();
  await page.getByRole("menuitemradio", { name: "Never" }).click();

  await dialog.getByRole("button", { name: "Open Account" }).click();
  await expect(dialog.getByText("Sample org")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
});

test("the Code page fits at 200 % zoom", async ({
  appPage: page,
  electronApp,
}) => {
  const zoom = (factor: number) =>
    electronApp.evaluate(({ BrowserWindow: windows }, value) => {
      windows.getAllWindows()[0]?.webContents.setZoomFactor(value);
    }, factor);
  await page.keyboard.press("Control+,");
  const dialog = page.getByRole("dialog", { name: "Settings" });
  await dialog.getByRole("button", { name: "Code", exact: true }).click();
  const views = dialog.getByRole("group", { name: "Default transcript view" });
  await expect(views).toBeVisible();

  await zoom(2);
  // How far the page's own scroller could move sideways.
  const sideways = () =>
    views.evaluate((group) => {
      const page = group.parentElement?.parentElement;
      return page == null ? null : page.scrollWidth - page.clientWidth;
    });
  await expect
    .poll(() => page.evaluate(() => devicePixelRatio))
    .toBeGreaterThanOrEqual(2);
  await expect.poll(sideways).toBe(0);

  await zoom(1);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
});
