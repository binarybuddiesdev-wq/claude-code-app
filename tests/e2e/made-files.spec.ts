import { expect, test } from "./fixtures";

test("a file made while answering shows beside the chat, and has a card (F41)", async ({
  appPage: page,
  electronApp: app,
}) => {
  // In a folder of its own: after an incognito chat, a saved chat is shown no files from
  // the folder that one worked in (F31), and incognito.spec works in the app's own.
  await page.reload();
  await page.getByRole("button", { name: "Choose folder" }).click();
  await page.getByRole("menuitemradio", { name: "Add folder…" }).click();
  const trust = page.getByRole("alertdialog");
  const chosen = page.getByRole("button", { name: "project", exact: true });
  // An earlier spec may have trusted it already.
  await expect(trust.or(chosen)).toBeVisible();
  if (await trust.isVisible()) {
    await trust.getByRole("button", { name: "Trust this folder" }).click();
  }
  await expect(chosen).toBeVisible();
  const resize = (width: number, height: number) =>
    app.evaluate(
      (electron, size) => {
        electron.BrowserWindow.getAllWindows()[0]?.setContentSize(...size);
      },
      [width, height] as const,
    );
  const box = page.getByRole("textbox", { name: "Message" });
  await box.fill("make a file");
  await page.keyboard.press("Enter");

  const files = page.getByRole("region", { name: "Files made" });
  await expect(files).toContainText("Spreadsheet · CSV");
  // By itself, and the keyboard stays in the message box.
  const panel = page.getByRole("complementary", { name: "File preview" });
  await expect(panel).toContainText("tea,3");
  await expect(box).toBeFocused();
  // Not clicked: it would start a real program on this PC.
  await expect(
    panel.getByRole("button", { name: "Open in Excel" }),
  ).toBeInViewport();
  await expect(
    files.getByRole("button", { name: "Open in Excel: prices.csv" }),
  ).toBeInViewport();
  await page.screenshot({ path: "test-results/made-files.png" });

  await panel.getByRole("button", { name: "Close preview" }).click();
  await expect(panel).toHaveCount(0);
  await files.getByRole("button", { name: "Preview prices.csv" }).click();
  await expect(panel).toContainText("tea,3");

  // A narrow window has no room for both: the panel covers the chat.
  await resize(760, 560);
  await expect(
    panel.getByRole("button", { name: "Close preview" }),
  ).toBeInViewport();
  await page.screenshot({ path: "test-results/made-files-narrow.png" });
  await panel.getByRole("button", { name: "Close preview" }).click();
  await resize(1200, 800);
  await page.getByRole("button", { name: "New", exact: true }).click();
  await page.reload();
});
