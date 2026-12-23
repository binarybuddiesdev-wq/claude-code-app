/** The chat list's menus, as the desktop app's (F29). */
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

const list = (page: Page) => page.getByRole("navigation", { name: "Chats" });
const row = (page: Page, title: string) =>
  list(page).getByRole("button", { name: title, exact: true });
const options = async (page: Page, title: string) => {
  await row(page, title).hover();
  await list(page)
    .getByRole("button", { name: `Options for ${title}` })
    .click();
};
const filter = async (page: Page, group: string, choice: string) => {
  await list(page)
    .getByRole("button", { name: "Filter and sort chats" })
    .click();
  await page.getByRole("menuitem", { name: new RegExp(`^${group}`) }).click();
  await page.getByRole("menuitemradio", { name: choice, exact: true }).click();
};

const make = async (page: Page, title: string) => {
  await page.getByRole("button", { name: "New", exact: true }).click();
  const box = page.getByRole("textbox", { name: "Message" });
  await box.fill(title);
  await box.press("Enter");
  await expect(row(page, title)).toBeVisible();
};

test.beforeEach(async ({ appPage: page }) => {
  await page.reload();
  await expect(page.getByRole("textbox", { name: "Message" })).toBeVisible();
});

test("letters in the open menu pin, mark, archive and delete", async ({
  appPage: page,
}) => {
  await make(page, "letters");

  await options(page, "letters");
  await page.keyboard.press("p");
  await expect(
    list(page).getByRole("heading", { name: "Pinned" }),
  ).toBeVisible();
  await options(page, "letters");
  await page.keyboard.press("p");

  await options(page, "letters");
  await page.keyboard.press("u");
  await expect(list(page).getByRole("img", { name: "Unread" })).toBeVisible();
  await row(page, "letters").click();
  await page.getByRole("button", { name: "New", exact: true }).click();
  await row(page, "letters").click();
  await expect(list(page).getByRole("img", { name: "Unread" })).toHaveCount(0);

  await options(page, "letters");
  await page.keyboard.press("a");
  await expect(row(page, "letters")).toHaveCount(0);

  await filter(page, "Status", "Archived");
  await expect(row(page, "letters")).toBeVisible();
  await options(page, "letters");
  await page.keyboard.press("Backspace");
  await page.getByRole("button", { name: "Delete chat" }).click();
  await expect(row(page, "letters")).toHaveCount(0);
  await filter(page, "Status", "Active");
});

test("the filter sorts and groups, and is remembered", async ({
  appPage: page,
}) => {
  await make(page, "zebra");
  await make(page, "apple");

  await filter(page, "Sort by", "Name");
  await filter(page, "Group by", "Date");
  await page.reload();

  const today = list(page).locator("section", {
    has: page.getByRole("button", { name: "Today", exact: true }),
  });
  await expect(today).toBeVisible();
  const titles = await today
    .getByRole("button", { name: /^(apple|zebra)$/ })
    .allTextContents();
  expect(titles).toEqual(["apple", "zebra"]);

  await filter(page, "Sort by", "Last activity");
  await filter(page, "Group by", "None");
});

test("pointing at a chat shows its date", async ({ appPage: page }) => {
  await make(page, "dated");

  await row(page, "dated").hover();

  await expect(
    list(page).getByText(/^dated[A-Z][a-z]{2} \d{1,2}$/),
  ).toBeVisible();
});
