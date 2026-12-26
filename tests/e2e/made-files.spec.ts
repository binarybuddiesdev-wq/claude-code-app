import { expect, test } from "./fixtures";

test("a file made while answering has a card that previews it (F41)", async ({
  appPage: page,
}) => {
  await page.getByRole("textbox", { name: "Message" }).fill("make a file");
  await page.keyboard.press("Enter");

  const files = page.getByRole("region", { name: "Files made" });
  await expect(files).toContainText("Spreadsheet · CSV");
  await page.screenshot({ path: "test-results/made-files.png" });
  await files.getByRole("button", { name: "Preview prices.csv" }).click();
  await expect(page.getByRole("dialog")).toContainText("tea,3");
  await page.screenshot({ path: "test-results/made-preview.png" });
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "New", exact: true }).click();
});
