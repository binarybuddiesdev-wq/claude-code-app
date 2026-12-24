import { expect, test } from "./fixtures";

test("keeps the language Claude replies in (F28)", async ({
  appPage: page,
}) => {
  // An earlier spec may have left the page mid-way.
  await page.reload();
  await expect(page.getByRole("textbox", { name: "Message" })).toBeVisible({
    timeout: 30_000,
  });
  // The button is named by the user's name; earlier specs leave it empty.
  const account = page.getByRole("button", { name: "Claude Code App" });
  const openLanguages = async () => {
    await account.click();
    await page.getByRole("menuitem", { name: /Claude replies in/ }).click();
  };
  const choice = (name: string) =>
    page.getByRole("menuitemradio", { name, exact: true });

  await openLanguages();
  await choice("Français").click();
  await openLanguages();
  await expect(choice("Français")).toHaveAttribute("aria-checked", "true");

  // The app is shared by the worker's specs.
  await choice("Default").click();
  await openLanguages();
  await expect(choice("Default")).toHaveAttribute("aria-checked", "true");
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
});
