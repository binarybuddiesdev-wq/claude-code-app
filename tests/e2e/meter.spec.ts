import { expect, test } from "./fixtures";

test("changed files and the usage meter show after an answer (F38, F39)", async ({
  appPage: page,
}) => {
  await page.getByRole("textbox", { name: "Message" }).fill("meter");
  await page.keyboard.press("Enter");

  const card = page.getByRole("region", { name: "Changed files" });
  await card.getByRole("button", { name: /greet\.ts/ }).click();
  await expect(card).toContainText("const bye = 3;");

  const meter = page.getByRole("group", { name: "Usage" });
  await expect(meter).toContainText("Context 15%");
  await expect(meter).toContainText("Week 85%");
  await page.screenshot({ path: "test-results/meter.png" });
  await page.getByRole("button", { name: "New", exact: true }).click();
});
