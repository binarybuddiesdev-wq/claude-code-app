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

test("a chat moves to a section and stays there (F32)", async ({
  appPage: page,
  electronApp,
}) => {
  const group = (name: string) =>
    list(page).locator("section", {
      has: page.getByRole("button", { name, exact: true }),
    });
  const menuOf = async (name: string, choice: string) => {
    await group(name).getByRole("heading").hover();
    await list(page)
      .getByRole("button", { name: `Options for section ${name}` })
      .click();
    await page.getByRole("menuitem", { name: choice, exact: true }).click();
  };
  await make(page, "sorted");

  await options(page, "sorted");
  await page.getByRole("menuitem", { name: /^Move to section/ }).click();
  await page.getByRole("menuitem", { name: "New section" }).click();
  await page.getByRole("textbox", { name: "Section name" }).fill("Work");
  await page.keyboard.press("Enter");
  await expect(
    group("Work").getByRole("button", { name: "sorted", exact: true }),
  ).toBeVisible();
  await expect(
    group("Recents").getByRole("button", { name: "sorted", exact: true }),
  ).toHaveCount(0);

  // The longest name neither pushes the buttons out nor widens the list.
  const long = "W".repeat(50);
  await menuOf("Work", "Rename");
  await page.getByRole("textbox", { name: "Section name" }).fill(long);
  await page.keyboard.press("Enter");
  await group(long).getByRole("heading").hover();
  const button = list(page).getByRole("button", {
    name: `Options for section ${long}`,
  });
  await expect(button).toBeInViewport({ ratio: 1 });
  expect(
    await list(page)
      .locator("[data-scroll]")
      .evaluate((box) => box.scrollWidth - box.clientWidth),
  ).toBe(0);

  // In a low window, every row of a chat's menu can still be reached.
  const resize = (height: number) =>
    electronApp.evaluate(({ BrowserWindow: windows }, wanted) => {
      windows.getAllWindows()[0]?.setContentSize(1100, wanted);
    }, height);
  await resize(520);
  await options(page, "sorted");
  for (const name of ["Pin", "Rename", "Delete"]) {
    await expect(
      page.getByRole("menuitem", { name, exact: true }),
    ).toBeInViewport({ ratio: 1 });
  }
  await page.keyboard.press("Escape");
  await resize(700);

  // From the disk, not from the window.
  await page.reload();
  await expect(
    group(long).getByRole("button", { name: "sorted", exact: true }),
  ).toBeVisible();

  await menuOf(long, "Delete");
  await page.getByRole("button", { name: "Delete section" }).click();
  await expect(
    group("Recents").getByRole("button", { name: "sorted", exact: true }),
  ).toBeVisible();
  await expect(group(long)).toHaveCount(0);
});

test("with every page hidden, each is still reached through More (F33)", async ({
  appPage: page,
}) => {
  const edit = async (check: boolean) => {
    await list(page).getByRole("button", { name: "More" }).click();
    await page.getByRole("menuitem", { name: "Edit sidebar…" }).click();
    const dialog = page.getByRole("dialog", { name: "Edit sidebar" });
    for (const name of ["Projects", "Scheduled", "Plugins"]) {
      await dialog.getByRole("checkbox", { name }).setChecked(check);
    }
    await dialog.getByRole("button", { name: "Done" }).click();
  };
  await edit(false);
  await page.reload();

  await expect(row(page, "Scheduled")).toHaveCount(0);
  await list(page).getByRole("button", { name: "More" }).click();
  await page.getByRole("menuitem", { name: "Scheduled" }).click();
  await expect(
    page.getByRole("heading", { name: /Scheduled/ }).first(),
  ).toBeVisible();

  // Left as it was found, for the specs that share the app.
  await edit(true);
  await page.getByRole("button", { name: "New", exact: true }).click();
});
