import { expect, test } from "./fixtures";

test("the smallest window at 200% zoom does not scroll sideways (05 §4)", async ({
  appPage: page,
  electronApp: app,
}) => {
  const resize = (size: readonly number[], zoom: number) =>
    app.evaluate(
      ({ BrowserWindow: windows }, [width, height, factor]) => {
        const window = windows.getAllWindows()[0];
        window?.setSize(width ?? 0, height ?? 0);
        window?.webContents.setZoomFactor(factor ?? 1);
      },
      [...size, zoom],
    );
  await page.getByRole("textbox", { name: "Message" }).fill("sample");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("table")).toBeVisible();
  const before = await app.evaluate(
    ({ BrowserWindow: windows }) => windows.getAllWindows()[0]?.getSize() ?? [],
  );
  await resize([720, 520], 2);
  // The narrow window closes the sidebar; open it again.
  const recents = page.getByText("Recents");
  await expect(recents).toHaveCount(0);
  await page.keyboard.press("Control+b");
  await expect(recents).toBeVisible();

  await expect
    .poll(() =>
      page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      ),
    )
    .toBeLessThanOrEqual(0);

  await resize(before, 1);
  await page.getByRole("button", { name: "New", exact: true }).click();
});
