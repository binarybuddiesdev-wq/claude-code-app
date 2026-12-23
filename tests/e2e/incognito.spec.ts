/** A chat that is not kept (F31). */
import { expect, test } from "./fixtures";

test("an incognito chat is answered but never listed", async ({
  appPage: page,
}) => {
  await page.reload();
  const box = page.getByRole("textbox", { name: "Message" });
  await expect(box).toBeVisible();
  const ghost = page.getByRole("button", { name: "Incognito chat" });
  await ghost.click();
  await expect(ghost).toHaveAttribute("aria-pressed", "true");

  await expect(
    page.getByRole("heading", { name: "You're incognito" }),
  ).toBeVisible();

  await box.fill("kept nowhere");
  await box.press("Enter");

  const list = page.getByRole("navigation", { name: "Chats" });
  await expect(page.getByRole("heading", { name: "Sample" })).toBeVisible();
  await expect(list.getByRole("button", { name: "kept nowhere" })).toHaveCount(
    0,
  );

  await page.getByRole("button", { name: "New", exact: true }).click();
  await expect(page.getByText("kept nowhere")).toHaveCount(0);
  await expect(ghost).toHaveAttribute("aria-pressed", "false");
});
