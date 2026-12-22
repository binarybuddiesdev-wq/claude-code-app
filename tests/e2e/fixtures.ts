import {
  _electron as electron,
  test as base,
  type ElectronApplication,
  type Page,
} from "@playwright/test";

type TestFixtures = { readonly appPage: Page };
type WorkerFixtures = { readonly electronApp: ElectronApplication };

/**
 * Launches the built app once per worker and keeps a screenshot when a test fails.
 * Playwright's `use.trace` does not apply to `_electron`, and context tracing made the
 * worker teardown hang with Electron left running, so no trace is recorded.
 */
export const test = base.extend<TestFixtures, WorkerFixtures>({
  electronApp: [
    async ({}, use) => {
      // Starts the build in out/ the way the packaged app starts: no dev server.
      const app = await electron.launch({ args: ["."] });
      await use(app);
      await app.close();
    },
    { scope: "worker" },
  ],

  appPage: async ({ electronApp }, use, testInfo) => {
    const page = await electronApp.firstWindow();
    await page.waitForLoadState("domcontentloaded");

    await use(page);

    if (testInfo.status !== testInfo.expectedStatus) {
      await page.screenshot({ path: testInfo.outputPath("failure.png") });
    }
  },
});

export { expect } from "@playwright/test";
