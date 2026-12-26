import { expect, test } from "./fixtures";

test("Anthropic's skills are offered once and added on a yes (F40, S48)", async ({
  appPage: page,
  electronApp,
}) => {
  // The native dialog, answered as a click on "Install" would.
  await electronApp.evaluate(({ dialog }) => {
    dialog.showMessageBox = () =>
      Promise.resolve({ response: 0, checkboxChecked: false });
  });
  await page.getByRole("button", { name: "New", exact: true }).click();
  const offer = page.getByRole("region", { name: "Anthropic's skills" });
  await expect(offer).toContainText("github.com/anthropics/skills");
  await page.screenshot({ path: "test-results/skills-offer.png" });

  await offer.getByRole("button", { name: "Add skills" }).click();
  await expect(offer).toHaveCount(0);

  await page.getByRole("button", { name: "Plugins" }).first().click();
  await page.getByRole("tab", { name: "Skills" }).click();
  await expect(offer).toContainText("Installed");
  await page.screenshot({ path: "test-results/skills-panel.png" });
  await page.getByRole("button", { name: "New", exact: true }).click();
});
