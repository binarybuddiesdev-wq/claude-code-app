import { expect, test } from "./fixtures";

/** The releases are scripted in this build: no request is made (S47). */
test("checks, downloads and offers to install, each on a click (F37)", async ({
  appPage: page,
}) => {
  await page.keyboard.press("Control+,");
  await page.getByRole("button", { name: "Desktop app" }).click();
  await page.getByRole("button", { name: "Check for updates" }).click();
  const panel = page.getByRole("dialog", { name: "Updates" });

  await expect(panel.getByText(/Version 9\.9\.9 is available/)).toBeVisible();
  await panel.getByRole("button", { name: "Download" }).click();
  await expect(
    panel.getByRole("button", { name: "Restart and install" }),
  ).toBeVisible();
  await panel.getByRole("button", { name: "Close" }).click();
  await expect(panel).toHaveCount(0);
});
