/** Unsent text stays with its chat (F2). */
import { expect, test } from "./fixtures";

test("each chat keeps its own unsent text", async ({ appPage: page }) => {
  const box = page.getByRole("textbox", { name: "Message" });
  const chats = page.getByRole("navigation", { name: "Chats" });
  const go = (name: string) =>
    chats.getByRole("button", { name, exact: true }).click();
  await page.getByRole("button", { name: "New", exact: true }).click();
  await box.fill("drafted chat");
  await box.press("Enter");
  await expect(page.getByRole("log")).toContainText("drafted chat");
  await expect(box).toHaveValue("");
  await box.fill("line one\nline two\nline three");
  const tall = await box.evaluate((area) => area.clientHeight);

  await page.getByRole("button", { name: "New", exact: true }).click();
  await expect(box).toHaveValue("");
  await box.fill("for later");
  await go("drafted chat");

  await expect(box).toHaveValue("line one\nline two\nline three");
  // Its messages come after its draft, and their scroll bar can re-wrap the box.
  await expect(page.getByRole("log")).toContainText("drafted chat");
  // The box is as tall as the text that came back.
  expect(await box.evaluate((area) => area.clientHeight)).toBe(tall);

  await box.fill("");
  await page.getByRole("button", { name: "New", exact: true }).click();
  await expect(box).toHaveValue("for later");

  // Back from another page, typing goes on after the text.
  await page.getByRole("button", { name: "Projects", exact: true }).click();
  await page.getByRole("button", { name: "New", exact: true }).click();
  await expect(box).toBeFocused();
  await page.keyboard.type(" today");
  await expect(box).toHaveValue("for later today");
  await box.fill("");
});
