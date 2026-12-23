/** Each setting must change something real, not only remember the choice (07 §8). */
import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./fixtures";

const messageBox = (page: Page) =>
  page.getByRole("textbox", { name: "Message" });

const settings = async (page: Page, section: string) => {
  await page.keyboard.press("Control+,");
  await page.getByRole("button", { name: section, exact: true }).click();
};
const close = (page: Page) => page.keyboard.press("Escape");

const choose = async (page: Page, label: string, option: string) => {
  await page.getByRole("button", { name: label, exact: true }).click();
  await page.getByRole("menuitemradio", { name: option, exact: true }).click();
};

const style = (target: Locator, property: string) =>
  target.evaluate(
    (element, name) => getComputedStyle(element).getPropertyValue(name),
    property,
  );

/** A chat with the sample reply, which has a code block. */
const sampleChat = async (page: Page) => {
  await page.getByRole("button", { name: "New", exact: true }).click();
  await messageBox(page).fill("sample");
  await messageBox(page).press("Enter");
  await expect(page.getByRole("log").locator("pre code")).toBeVisible();
};

test.beforeEach(async ({ appPage: page }) => {
  await page.reload();
  await expect(messageBox(page)).toBeVisible();
});

test("code font and size change the code in a reply", async ({
  appPage: page,
}) => {
  await sampleChat(page);
  const code = page.getByRole("log").locator("pre code");
  await settings(page, "Appearance");
  await choose(page, "Code font size", "16 px");
  await page.getByRole("textbox", { name: "Code font" }).fill("Consolas");
  await page.getByRole("textbox", { name: "Code font" }).blur();
  await close(page);

  expect(await style(code, "font-size")).toBe("16px");
  expect(await style(code, "font-family")).toContain("Consolas");

  await settings(page, "Appearance");
  await choose(page, "Code font size", "Default · 13 px");
  await page.getByRole("textbox", { name: "Code font" }).fill("");
  await page.getByRole("textbox", { name: "Code font" }).blur();
});

test("a code theme colours the code in a reply", async ({ appPage: page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await sampleChat(page);
  const keyword = page.getByRole("log").locator(".hljs-keyword").first();
  const before = await style(keyword, "color");
  await settings(page, "Appearance");
  await choose(page, "Dark code theme", "GitHub Dark");
  await close(page);

  expect(await style(keyword, "color")).toBe("rgb(255, 123, 114)");
  expect(before).not.toBe("rgb(255, 123, 114)");

  await settings(page, "Appearance");
  await choose(page, "Dark code theme", "App Dark");
  await page.emulateMedia({ colorScheme: null });
});

test("fonts, width and contrast change the page", async ({ appPage: page }) => {
  await sampleChat(page);
  const log = page.getByRole("log");
  const body = page.locator("body");
  const root = page.locator("html");
  const narrow = await style(log, "max-width");
  const border = await style(root, "--border");

  await settings(page, "Appearance");
  await choose(page, "Response font", "Serif");
  await choose(page, "Interface font", "Serif");
  await choose(page, "Transcript width", "Wide");
  await choose(page, "Contrast", "Increased");
  await close(page);

  expect(await style(log, "font-family")).toContain("Georgia");
  expect(await style(body, "font-family")).toContain("Source Serif");
  expect(await style(log, "max-width")).not.toBe(narrow);
  expect(await style(root, "--border")).not.toBe(border);

  await settings(page, "Appearance");
  await choose(page, "Response font", "Sans serif");
  await choose(page, "Interface font", "Default");
  await choose(page, "Transcript width", "Narrow");
  await choose(page, "Contrast", "System");
});

test("Zoom changes the window and Theme changes Windows' colours", async ({
  appPage: page,
  electronApp,
}) => {
  const zoom = () =>
    electronApp.evaluate((electron) =>
      electron.BrowserWindow.getAllWindows()[0]?.webContents.getZoomFactor(),
    );
  const theme = () =>
    electronApp.evaluate(({ nativeTheme }) => nativeTheme.themeSource);
  await settings(page, "Appearance");

  await choose(page, "Zoom", "115%");
  await expect.poll(zoom).toBeCloseTo(1.15, 2);
  await page.getByRole("button", { name: "Dark", exact: true }).click();
  await expect.poll(theme).toBe("dark");

  await choose(page, "Zoom", "100%");
  await page.getByRole("button", { name: "Match system" }).click();
  await expect.poll(zoom).toBeCloseTo(1, 2);
});

test("Focus hides the steps and Verbose unfolds them", async ({
  appPage: page,
}) => {
  await page.getByRole("button", { name: "New", exact: true }).click();
  await messageBox(page).fill("steps");
  await messageBox(page).press("Enter");
  await expect(page.getByRole("log")).toContainText("Listed.");
  const view = async (name: string) => {
    await settings(page, "Code");
    await page
      .getByRole("group", { name: "Default transcript view" })
      .getByRole("button", { name })
      .click();
    await close(page);
  };
  const steps = page.getByRole("log").locator("details");

  await view("Focus");
  await expect(steps).toHaveCount(0);
  await view("Verbose");
  await expect(steps.first()).toHaveAttribute("open", "");
  await view("Normal");
  await expect(steps.first()).not.toHaveAttribute("open", "");
});

test("Ctrl+Enter as the send key keeps Enter for a new line", async ({
  appPage: page,
}) => {
  await page.getByRole("button", { name: "New", exact: true }).click();
  await settings(page, "Code");
  await choose(page, "Send messages with", "Ctrl+Enter");
  await close(page);

  await messageBox(page).fill("sample");
  await messageBox(page).press("Enter");
  await expect(messageBox(page)).toHaveValue("sample\n");
  await messageBox(page).press("Control+Enter");
  await expect(messageBox(page)).toHaveValue("");

  await settings(page, "Code");
  await choose(page, "Send messages with", "Enter");
});

test("the name is greeted only while asked to", async ({ appPage: page }) => {
  await page.getByRole("button", { name: "New", exact: true }).click();
  const greeting = page.getByRole("heading", { level: 1 });
  await settings(page, "Account");
  await page
    .getByRole("textbox", { name: "What should Claude call you?" })
    .fill("Sam");
  await close(page);
  await expect(greeting).toContainText("Sam");

  await settings(page, "Account");
  await page
    .getByRole("switch", { name: "Greet you by name in this app" })
    .click();
  await close(page);
  await expect(greeting).not.toContainText("Sam");

  await settings(page, "Account");
  await page
    .getByRole("switch", { name: "Greet you by name in this app" })
    .click();
  await page
    .getByRole("textbox", { name: "What should Claude call you?" })
    .fill("");
});

test("single-key shortcuts stop when turned off", async ({ appPage: page }) => {
  await page.getByRole("button", { name: "New", exact: true }).click();
  await settings(page, "Appearance");
  await page.getByRole("switch", { name: "Single-key shortcuts" }).click();
  await close(page);
  await messageBox(page).blur();

  await page.keyboard.press("h");
  await expect(messageBox(page)).toHaveValue("");

  await settings(page, "Appearance");
  await page.getByRole("switch", { name: "Single-key shortcuts" }).click();
});

test("Motion reduced stops the animations", async ({ appPage: page }) => {
  await settings(page, "Appearance");
  await choose(page, "Motion", "Reduced");

  const button = page.getByRole("button", { name: "Motion", exact: true });
  expect(await style(button, "transition-duration")).toBe("0s");

  await choose(page, "Motion", "System");
});
