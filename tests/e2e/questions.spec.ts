import { expect, test } from "./fixtures";

test("a question is answered by choosing, and stays in the chat (F36, S26)", async ({
  appPage: page,
}) => {
  await page.getByRole("textbox", { name: "Message" }).fill("question");
  await page.keyboard.press("Enter");
  const card = page.getByRole("group", { name: /^Which/ });
  await expect(card).toContainText("Warm, bold and energetic");
  await expect(card).toBeFocused();

  await card.getByRole("button", { name: /Green/ }).click();
  await card.getByRole("checkbox", { name: /Apple/ }).click();
  await card.getByRole("textbox", { name: "Something else" }).fill("Mango");
  await card.getByRole("button", { name: "Send all" }).click();

  const log = page.getByRole("log");
  await expect(log).toContainText("Apple, Mango");
  await expect(log).toContainText("It was allowed.");
  await page.getByRole("button", { name: "New", exact: true }).click();
});
