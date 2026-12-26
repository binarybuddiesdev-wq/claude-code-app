/** A chat's own window and its link (F29). */
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

const list = (page: Page) => page.getByRole("navigation", { name: "Chats" });
const menu = async (page: Page, title: string, item: string) => {
  await list(page).getByRole("button", { name: title, exact: true }).hover();
  await list(page)
    .getByRole("button", { name: `Options for ${title}` })
    .click();
  await page.getByRole("menuitem", { name: item }).click();
};
const make = async (page: Page, title: string) => {
  await page.getByRole("button", { name: "New", exact: true }).click();
  const box = page.getByRole("textbox", { name: "Message" });
  await box.fill(title);
  await box.press("Enter");
  await expect(
    list(page).getByRole("button", { name: title, exact: true }),
  ).toBeVisible();
};

test("a chat opens in its own window, which shows it", async ({
  appPage: page,
  electronApp,
}) => {
  await make(page, "windowed");

  const opened = electronApp.waitForEvent("window");
  await menu(page, "windowed", "Open in new window");
  const other = await opened;

  await expect(other.getByRole("log")).toContainText("windowed");
  // Told apart in the taskbar.
  await expect.poll(() => other.title()).toBe("windowed - Claude Code App");
  // It is that chat's alone: no list to wander off with (S23).
  await expect(other.getByRole("navigation", { name: "Chats" })).toHaveCount(0);
  // What is sent there shows here too.
  const box = other.getByRole("textbox", { name: "Message" });
  await box.fill("from the other window");
  await box.press("Enter");
  await expect(page.getByRole("log")).toContainText("from the other window");
  await other.close();
});

test("a theme change repaints every window's frame", async ({
  appPage: page,
  electronApp,
}) => {
  await make(page, "repainted");
  const opened = electronApp.waitForEvent("window");
  await menu(page, "repainted", "Open in new window");
  const other = await opened;
  const frames = (theme: "dark" | "light" | "system") =>
    electronApp.evaluate(({ BrowserWindow: windows, nativeTheme }, chosen) => {
      nativeTheme.themeSource = chosen;
      return windows
        .getAllWindows()
        .map((window) => window.getBackgroundColor().toLowerCase());
    }, theme);

  await expect.poll(() => frames("dark")).toEqual(["#191919", "#191919"]);
  await expect.poll(() => frames("light")).toEqual(["#faf9f5", "#faf9f5"]);

  await frames("system");
  await other.close();
});

test("a copied link finds its chat in Search", async ({
  appPage: page,
  electronApp,
}) => {
  await make(page, "linked");
  await menu(page, "linked", "Copy link");
  await expect
    .poll(() => electronApp.evaluate(({ clipboard }) => clipboard.readText()))
    .toMatch(/^claude-code-app:\/\/chat\//);
  const link = await electronApp.evaluate(({ clipboard }) =>
    clipboard.readText(),
  );
  await page.getByRole("button", { name: "New", exact: true }).click();

  await page.keyboard.press("Control+k");
  await page.getByRole("combobox", { name: "Search chats" }).fill(link);

  await expect(page.getByRole("option", { name: "linked" })).toBeVisible();
  await page.keyboard.press("Escape");
});

test("a section made in a chat's own window shows in the main one (F32)", async ({
  appPage: page,
  electronApp,
}) => {
  await make(page, "filed");
  const opened = electronApp.waitForEvent("window");
  await menu(page, "filed", "Open in new window");
  const other = await opened;

  await other.getByRole("button", { name: "Chat menu" }).click();
  await other.getByRole("menuitem", { name: /^Move to section/ }).click();
  await other.getByRole("menuitem", { name: "New section" }).click();
  await other.getByRole("textbox", { name: "Section name" }).fill("Elsewhere");
  await other.keyboard.press("Enter");
  // Saved once its menu says so; closing the window sooner would cut that off.
  await expect(async () => {
    await other.getByRole("button", { name: "Chat menu" }).click();
    await other.getByRole("menuitem", { name: /^Move to section/ }).click();
    const choice = other.getByRole("menuitemradio", { name: "Elsewhere" });
    const isSaved = await choice.isChecked();
    await other.keyboard.press("Escape");
    await other.keyboard.press("Escape");
    expect(isSaved).toBe(true);
  }).toPass();
  await other.close();
  // Which window Windows puts in front is not the test's to decide.
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));

  const heading = list(page).getByRole("heading", { name: "Elsewhere" });
  await expect(heading).toBeVisible();
  await heading.hover();
  await list(page)
    .getByRole("button", { name: "Options for section Elsewhere" })
    .click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
  await page.getByRole("button", { name: "Delete section" }).click();
  await expect(heading).toHaveCount(0);
});
