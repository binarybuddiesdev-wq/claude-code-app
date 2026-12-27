/** Files suggested after "@" (F45). */
import { unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "./fixtures";

test("a file of the chosen folder is suggested and put in the box", async ({
  appPage: page,
  sandbox,
}) => {
  const path = join(sandbox.project, "mentioned.txt");
  writeFileSync(path, "x");
  await page.reload();
  await page.getByRole("button", { name: "Choose folder" }).click();
  await page.getByRole("menuitemradio", { name: "Add folder…" }).click();
  const trust = page.getByRole("alertdialog");
  const chosen = page.getByRole("button", { name: "project", exact: true });
  // An earlier spec may have trusted it already.
  await expect(trust.or(chosen)).toBeVisible();
  if (await trust.isVisible()) {
    await trust.getByRole("button", { name: "Trust this folder" }).click();
  }
  await expect(chosen).toBeVisible();

  const box = page.getByRole("textbox", { name: "Message" });
  await box.fill("@ment");
  await page.getByRole("option", { name: "mentioned.txt" }).click();
  await expect(box).toHaveValue("@mentioned.txt ");

  await box.fill("");
  unlinkSync(path);
  await page.reload();
});
