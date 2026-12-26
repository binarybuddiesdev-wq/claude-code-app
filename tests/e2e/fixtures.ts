import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  _electron as electron,
  test as base,
  type ElectronApplication,
  type Page,
} from "@playwright/test";

type TestFixtures = { readonly appPage: Page };
type WorkerFixtures = {
  readonly electronApp: ElectronApplication;
  /**
   * A throwaway folder for the app's data, the project the tests pick and Claude Code's
   * configuration, so the user's own terminal sessions are never read.
   */
  readonly sandbox: {
    readonly userData: string;
    readonly project: string;
    readonly claude: string;
  };
};

const inherited = () =>
  Object.fromEntries(
    Object.entries(process.env).flatMap(([name, value]) =>
      value === undefined ? [] : [[name, value]],
    ),
  );

/**
 * Launches the built app once per worker and keeps a screenshot when a test fails.
 * Playwright's `use.trace` does not apply to `_electron`, and context tracing made the
 * worker teardown hang with Electron left running, so no trace is recorded.
 */
export const test = base.extend<TestFixtures, WorkerFixtures>({
  sandbox: [
    async ({}, use) => {
      const root = mkdtempSync(join(tmpdir(), "e2e-"));
      const project = join(root, "project");
      mkdirSync(project);
      await use({
        userData: join(root, "data"),
        project,
        claude: join(root, "claude"),
      });
      rmSync(root, { recursive: true, force: true, maxRetries: 5 });
    },
    { scope: "worker" },
  ],

  electronApp: [
    async ({ sandbox }, use) => {
      // The build in out/, with its own data folder so the user's is never touched.
      const app = await electron.launch({
        args: [".", `--user-data-dir=${sandbox.userData}`],
        env: { ...inherited(), CLAUDE_CONFIG_DIR: sandbox.claude },
      });
      // Chats without a folder must not write to the user's real Documents.
      await app.evaluate(({ app: electronApp }, documents) => {
        electronApp.setPath("documents", documents);
      }, sandbox.userData);
      // The native folder dialog cannot be driven; it answers with the sandbox project.
      await app.evaluate(({ dialog }, project) => {
        dialog.showOpenDialog = () =>
          Promise.resolve({ canceled: false, filePaths: [project] });
      }, sandbox.project);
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
