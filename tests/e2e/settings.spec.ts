import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

/** Settings, Usage, the model menu and commands, as a user meets them. */
test.describe.configure({ mode: "serial" });

// Each starts from a fresh page: an earlier spec leaves a blocked navigation behind,
// and a key pressed before the app is up is lost.
test.beforeEach(async ({ appPage: page }) => {
  await page.reload();
  await expect(page.getByRole("textbox", { name: "Message" })).toBeVisible({
    timeout: 30_000,
  });
});

test.afterEach(async ({ appPage: page }) => {
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
});

test("Settings opens on Usage and closes without a Done button (F13)", async ({
  appPage: page,
}) => {
  const dialog = page.getByRole("dialog", { name: "Settings" });

  await page.keyboard.press("Control+,");
  await expect(
    dialog.getByRole("heading", { name: /Your usage/ }),
  ).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Done" })).toHaveCount(0);
  await dialog.getByRole("button", { name: "Close", exact: true }).click();
  await expect(dialog).toBeHidden();

  await page.keyboard.press("Control+,");
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();

  await page.keyboard.press("Control+,");
  await page.mouse.click(5, 200);
  await expect(dialog).toBeHidden();
});

test("only one section looks selected while another is hovered", async ({
  appPage: page,
}) => {
  await page.keyboard.press("Control+,");
  const nav = page.getByRole("navigation", { name: "Settings sections" });
  const background = (name: string) =>
    nav
      .getByRole("button", { name })
      .evaluate((button) => getComputedStyle(button).backgroundColor);

  await nav.getByRole("button", { name: "Account" }).hover();

  await expect(nav.locator("[aria-current]")).toHaveCount(1);
  expect(await background("Account")).not.toBe(await background("Usage"));
});

test("the section search keeps the cursor while typing (F13)", async ({
  appPage: page,
}) => {
  await page.keyboard.press("Control+,");
  const search = page.getByRole("searchbox", { name: "Search settings" });
  const nav = page.getByRole("navigation", { name: "Settings sections" });

  await search.click();
  await page.keyboard.type("week");

  await expect(search).toHaveValue("week");
  await expect(nav.getByRole("button")).toHaveText(["Usage"]);
});

test("usage shows the plan's limits with 12-hour times (F25)", async ({
  appPage: page,
}) => {
  await page.keyboard.press("Control+,");
  const dialog = page.getByRole("dialog", { name: "Settings" });

  await expect(
    dialog.getByRole("progressbar", { name: "This week" }),
  ).toBeVisible();
  await expect(
    dialog.getByText(/Resets .*\d{1,2}:\d{2} [AP]M/).first(),
  ).toBeVisible();
  await expect(dialog.getByText(/Last updated: /)).toBeVisible();
});

test("the name from Settings reaches the greeting (F24)", async ({
  appPage: page,
}) => {
  const open = async () => {
    await page.keyboard.press("Control+,");
    await page.getByRole("button", { name: "Account" }).click();
    return page.getByRole("textbox", { name: "What should Claude call you?" });
  };

  await (await open()).fill("Sam");
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText(", Sam");

  await (await open()).fill("");
});

test("the model menu names versions and opens its lists beside it (F10)", async ({
  appPage: page,
}) => {
  await page.getByRole("button", { name: /^(scripted|Default|\w+ 9)/ }).click();
  const menu = page.getByRole("menu", { name: "Model", exact: true });
  await expect(
    menu.getByRole("menuitemradio", { name: /^Opus \d/ }),
  ).toBeVisible();
  await expect(menu.getByRole("menuitemradio")).toHaveCount(4);

  await menu.getByRole("menuitem", { name: /^More models/ }).hover();
  const older = page.getByRole("menu", { name: "More models" });
  await expect(older.getByRole("menuitemradio").first()).toBeVisible();
  const [list, side] = [await menu.boundingBox(), await older.boundingBox()];
  expect(
    side !== null &&
      list !== null &&
      (side.x >= list.x + list.width || side.x + side.width <= list.x),
  ).toBe(true);

  await menu.getByRole("menuitem", { name: /^Effort/ }).hover();
  await expect(
    page.getByRole("menu", { name: "Effort" }).getByText("Default"),
  ).toBeVisible();
});

test("typing a slash lists the commands (F23)", async ({ appPage: page }) => {
  const box = page.getByRole("textbox", { name: "Message" });

  await box.fill("/comp");

  await expect(
    page.getByRole("option", { name: /compact/ }).first(),
  ).toBeVisible();
  await box.fill("");
});

test("/usage opens the app's own Usage page (F23)", async ({
  appPage: page,
}) => {
  const box = page.getByRole("textbox", { name: "Message" });

  await box.fill("/usage ");
  await box.press("Enter");

  await expect(page.getByRole("dialog", { name: "Settings" })).toBeVisible();
});

test("a dropdown opens over the dialog and changes the setting (F13)", async ({
  appPage: page,
}) => {
  await page.keyboard.press("Control+,");
  await page.getByRole("button", { name: "Appearance" }).click();
  const width = page.getByRole("button", { name: "Transcript width" });

  await width.click();
  const list = page.getByRole("menu", { name: "Transcript width" });
  await expect(list.getByRole("menuitemradio")).toHaveText([
    "Narrow",
    "Medium",
    "Wide",
  ]);
  await list.getByRole("menuitemradio", { name: "Wide" }).click();
  await expect(width).toHaveText("Wide");

  await width.click();
  await page.keyboard.press("Escape");
  // Only the list closes; the dialog stays.
  await expect(list).toBeHidden();
  await expect(page.getByRole("dialog", { name: "Settings" })).toBeVisible();
  await width.click();
  await page.getByRole("menuitemradio", { name: "Narrow" }).click();
});

test("the account menu leads to Settings (F13)", async ({ appPage: page }) => {
  await page.getByRole("button", { name: "Claude Code App" }).click();
  const menu = page.getByRole("menu", { name: "Account" });

  await expect(menu.getByRole("menuitem", { name: /^Usage/ })).toBeVisible();
  await menu.getByRole("menuitem", { name: /^Settings/ }).click();

  await expect(page.getByRole("dialog", { name: "Settings" })).toBeVisible();
});

test("/focus switches the transcript view (F26)", async ({ appPage: page }) => {
  const box = page.getByRole("textbox", { name: "Message" });
  const focus = page
    .getByRole("group", { name: "Default transcript view" })
    .getByRole("button", { name: "Focus" });
  const open = async () => {
    await page.keyboard.press("Control+,");
    await page.getByRole("button", { name: "Code", exact: true }).click();
  };

  await box.fill("/focus on");
  await box.press("Enter");
  await open();
  await expect(focus).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Escape");

  await box.fill("/focus off");
  await box.press("Enter");
  await open();
  await expect(focus).toHaveAttribute("aria-pressed", "false");
});

test("Appearance has the desktop app's settings and they apply (F27)", async ({
  appPage: page,
}) => {
  await page.keyboard.press("Control+,");
  await page.getByRole("button", { name: "Appearance" }).click();
  const root = page.locator("html");
  const pick = async (label: string, option: string) => {
    await page.getByRole("button", { name: label }).click();
    await page.getByRole("menuitemradio", { name: option }).click();
  };

  await pick("Interface font", "Serif");
  await expect(root).toHaveAttribute("data-ui-font", "serif");
  await pick("Contrast", "Increased");
  await expect(root).toHaveAttribute("data-contrast", "increased");
  await pick("Popups", "On-screen");
  await expect(page.getByRole("button", { name: "Popups" })).toHaveText(
    "On-screen",
  );
  await pick("Light code theme", "GitHub Light");
  await expect(
    page.getByRole("switch", { name: "Single-key shortcuts" }),
  ).toBeChecked();

  await pick("Interface font", "Default");
  await pick("Contrast", "System");
  await pick("Popups", "Auto-dismiss");
  await pick("Light code theme", "App Light");
});

test("typing anywhere goes to the message box (F27)", async ({
  appPage: page,
}) => {
  const box = page.getByRole("textbox", { name: "Message" });
  await box.blur();

  await page.keyboard.press("h");

  await expect(box).toBeFocused();
  await expect(box).toHaveValue("h");
  await box.fill("");
});

const openSettings = async (page: Page, section?: string) => {
  await page.keyboard.press("Control+,");
  if (section !== undefined) {
    await page.getByRole("button", { name: section, exact: true }).click();
  }
};

const choose = async (page: Page, label: string, option: string) => {
  await page.getByRole("button", { name: label, exact: true }).click();
  await page.getByRole("menuitemradio", { name: option, exact: true }).click();
};

test("Account shows the sign-in Claude Code reports (F28)", async ({
  appPage: page,
}) => {
  await openSettings(page, "Account");

  await expect(page.getByText("tester@example.test")).toBeVisible();
  await expect(page.getByText("Sample org")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Copy organization ID" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Open claude.ai" }),
  ).toBeVisible();
});

test("the profile is saved and names the account menu (F28)", async ({
  appPage: page,
}) => {
  await openSettings(page, "Account");
  await page.getByRole("textbox", { name: "Full name" }).fill("Sam Sample");
  await choose(page, "What best describes your work?", "Software engineer");
  await page.reload();

  await page.getByRole("button", { name: "Sam Sample" }).click();
  const menu = page.getByRole("menu", { name: "Account" });
  await expect(menu).toContainText("tester@example.test");
  await expect(menu.getByRole("menuitem")).toHaveText([
    /^Settings/,
    /^Usage/,
    /^Claude replies in/,
    "Help",
    "View all plans",
    "Check for updates",
    "Open data folder",
  ]);
  await page.keyboard.press("Escape");

  await openSettings(page, "Account");
  await expect(
    page.getByRole("button", { name: "What best describes your work?" }),
  ).toHaveText("Software engineer");
  await choose(page, "What best describes your work?", "Not set");
  await page.getByRole("textbox", { name: "Full name" }).fill("");
});

test("every section opens with its own settings (F13)", async ({
  appPage: page,
}) => {
  await openSettings(page);
  for (const [section, heading] of [
    ["Account", "Profile"],
    ["Appearance", "Accessibility"],
    ["Your Claude", "Instructions"],
    ["Notifications", "Notifications"],
    ["Privacy", "Your data"],
    ["Code", "Claude Code"],
    ["Desktop app", "Desktop app"],
  ] as const) {
    await page.getByRole("button", { name: section, exact: true }).click();
    await expect(
      page.getByRole("heading", { name: heading, exact: true }),
    ).toBeVisible();
  }
});

test("choices are still there after a reload (F13)", async ({
  appPage: page,
}) => {
  await openSettings(page, "Appearance");
  await choose(page, "Response font", "Serif");
  await choose(page, "Transcript width", "Medium");
  await choose(page, "Motion", "Reduced");
  await choose(page, "Code font size", "16 px");
  await page.getByRole("textbox", { name: "Code font" }).fill("Consolas");
  await page.getByRole("textbox", { name: "Code font" }).blur();
  await page.reload();

  const root = page.locator("html");
  await expect(root).toHaveAttribute("data-chat-font", "serif");
  await expect(root).toHaveAttribute("data-width", "medium");
  await expect(root).toHaveAttribute("data-motion", "reduced");
  await expect(root).toHaveAttribute("style", /--code-size: 16px/);
  await expect(root).toHaveAttribute("style", /Consolas/);

  await openSettings(page, "Appearance");
  await choose(page, "Response font", "Sans serif");
  await choose(page, "Transcript width", "Narrow");
  await choose(page, "Motion", "System");
  await choose(page, "Code font size", "Default · 13 px");
  await page.getByRole("textbox", { name: "Code font" }).fill("");
  await page.getByRole("textbox", { name: "Code font" }).blur();
});

test("Code leads to Appearance and offers four views (F26)", async ({
  appPage: page,
}) => {
  await openSettings(page, "Code");
  await expect(
    page
      .getByRole("group", { name: "Default transcript view" })
      .getByRole("button"),
  ).toHaveText(["Normal", "Focus", "Thinking", "Verbose"]);

  await page.getByRole("button", { name: "Open Appearance" }).click();

  await expect(
    page.getByRole("button", { name: "Interface font" }),
  ).toBeVisible();
});

test("Delete all asks before deleting anything (F13)", async ({
  appPage: page,
}) => {
  const box = page.getByRole("textbox", { name: "Message" });
  await box.fill("sample");
  await box.press("Enter");
  await expect(page.getByRole("log")).toContainText("sample");
  await openSettings(page, "Privacy");

  await page.getByRole("button", { name: "Delete all", exact: true }).click();

  await expect(page.getByRole("button", { name: "Cancel" })).toBeVisible();
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(
    page.getByRole("button", { name: "Delete all", exact: true }),
  ).toBeVisible();

  // The app is shared with the specs that follow.
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "Settings" })).toBeHidden();
});
