/** Tray, export and space used (F30). */
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

const openDesktop = async (page: Page) => {
  await page.reload();
  await expect(page.getByRole("textbox", { name: "Message" })).toBeVisible();
  await page.keyboard.press("Control+,");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Desktop app" })
    .click();
};

test("with the tray on, closing hides the window instead", async ({
  appPage: page,
  electronApp,
}) => {
  await openDesktop(page);
  await expect(page.getByText(/ MB$/)).toBeVisible();
  const tray = page.getByRole("switch", {
    name: "Keep running in the system tray",
  });
  await tray.click();
  await expect(tray).toBeChecked();
  // The switch moves before the main process has the setting. Saving it again answers
  // once it is applied, and closing before that would quit the app.
  await page.evaluate(
    "window.claudeCodeApp.preferences.set({ isKeptInTray: true })",
  );

  const isShown = () =>
    electronApp.evaluate((electron) =>
      electron.BrowserWindow.getAllWindows()[0]?.isVisible(),
    );
  await electronApp.evaluate((electron) => {
    electron.BrowserWindow.getAllWindows()[0]?.close();
  });
  await expect.poll(isShown).toBe(false);
  await electronApp.evaluate((electron) => {
    electron.BrowserWindow.getAllWindows()[0]?.show();
  });
  await expect.poll(isShown).toBe(true);

  await tray.click();
  await expect(tray).not.toBeChecked();
  // The next spec starts from the chat, not from this dialog.
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});
