import { expect, test } from "./fixtures";

test("a file Claude wrote opens beside the chat with line numbers (F47)", async ({
  appPage: page,
  electronApp: app,
}) => {
  await page.reload();
  const box = page.getByRole("textbox", { name: "Message" });
  await box.fill("write code");
  await page.keyboard.press("Enter");

  const card = page.getByRole("region", { name: "Changed files" });
  await card.getByRole("button", { name: /app\.ts/ }).click();
  await expect(
    card.getByRole("button", { name: "Open in editor" }),
  ).toBeVisible();
  await card.getByRole("button", { name: "Open", exact: true }).click();

  const panel = page.getByRole("complementary", { name: "File preview" });
  await expect(panel).toContainText("export const answer = 42;");
  // Shown as text, never run.
  await expect(panel).toContainText("<script>window.injected = 3</script>");
  expect(await page.evaluate(() => "injected" in window)).toBe(false);
  await expect(
    panel.getByRole("button", { name: "Close preview" }),
  ).toBeInViewport();
  await page.screenshot({ path: "test-results/text-file.png" });

  const width = async () => (await panel.boundingBox())?.width ?? 0;
  const before = await width();
  await panel.getByRole("button", { name: "Full width" }).click();
  expect(await width()).toBeGreaterThan(before * 1.3);
  await page.screenshot({ path: "test-results/text-file-wide.png" });

  await panel.getByRole("button", { name: "Full width" }).click();
  // Narrow, it covers the chat, and nothing behind it can be reached.
  const resize = (size: readonly [number, number]) =>
    app.evaluate((electron, [w, h]) => {
      electron.BrowserWindow.getAllWindows()[0]?.setContentSize(w, h);
    }, size);
  await resize([760, 560]);
  await expect(box).toBeHidden();
  await resize([1200, 800]);
  await expect(box).toBeVisible();

  await panel.getByRole("button", { name: "Close preview" }).click();
  await expect(panel).toHaveCount(0);
  // Stands in for the Recycle Bin, so that no run leaves a file in the real one.
  await app.evaluate((electron) => {
    electron.shell.trashItem = () => Promise.resolve();
  });
  const undo = card.getByRole("button", { name: "Undo" });
  await undo.click();
  const dialog = page.getByRole("alertdialog");
  await expect(dialog).toContainText("app.ts");
  await expect(dialog).toContainText("Recycle Bin");
  await page.screenshot({ path: "test-results/undo.png" });
  await dialog.getByRole("button", { name: "Undo changes" }).click();
  await expect(card).toContainText("Undone");
  await expect(undo).toHaveCount(0);
  await page.screenshot({ path: "test-results/undone.png" });

  const outputs = page.getByRole("button", {
    name: "Environment and outputs",
  });
  await outputs.click();
  await expect(panel).toContainText("Connectors needing attention");
  await expect(panel).toContainText("Memory");
  await page.screenshot({ path: "test-results/outputs.png" });
  await outputs.click();
  await expect(panel).toHaveCount(0);
  // A card that comes while the panel is open is not left behind it, however narrow.
  await outputs.click();
  await box.fill("approve this");
  await page.keyboard.press("Enter");
  const deny = page.getByRole("button", { name: "Deny" });
  await expect(deny).toBeVisible();
  await resize([760, 560]);
  await expect(deny).toBeInViewport();
  await expect(panel).toBeHidden();
  await page.screenshot({ path: "test-results/card-over-panel.png" });
  await deny.click();
  await expect(panel).toBeVisible();
  await resize([1200, 800]);
  await outputs.click();
  await page.getByRole("button", { name: "New", exact: true }).click();
});
