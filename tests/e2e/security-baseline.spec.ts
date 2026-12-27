import { spawn } from "node:child_process";
import { expect, test } from "./fixtures";

const APP_ENTRY_URL = "app://claude-code-app/index.html";
const S3_POLICY =
  "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

test("loads the app from the app scheme (S2)", async ({ appPage: page }) => {
  expect(page.url()).toBe(APP_ENTRY_URL);
  await expect(page.getByRole("textbox", { name: "Message" })).toBeVisible();
});

test("the page has no Node globals (S1: nodeIntegration off, sandbox on)", async ({
  appPage: page,
}) => {
  const globals = await page.evaluate(() => [typeof require, typeof process]);

  expect(globals).toEqual(["undefined", "undefined"]);
});

test("the preload exposes only the typed api object (S14)", async ({
  appPage: page,
}) => {
  const exposed = await page.evaluate(() => {
    const api: unknown = Reflect.get(window, "claudeCodeApp");
    return {
      type: typeof api,
      keys: typeof api === "object" && api !== null ? Object.keys(api) : null,
      hasIpcRenderer: "ipcRenderer" in window,
    };
  });

  expect(exposed).toEqual({
    type: "object",
    keys: [
      "data",
      "account",
      "usage",
      "preferences",
      "health",
      "folders",
      "schedules",
      "skills",
      "plugins",
      "projects",
      "sections",
      "updates",
      "sessions",
      "chats",
      "attachments",
      "steps",
      "undo",
      "approvals",
      "mode",
      "model",
      "connectors",
      "effort",
      "theme",
      "shell",
    ],
    hasIpcRenderer: false,
  });
});

test("window.open opens nothing (S4)", async ({
  appPage: page,
  electronApp: app,
}) => {
  const opened = await page.evaluate(
    () => window.open("https://example.com") === null,
  );

  expect(opened).toBe(true);
  expect(app.windows()).toHaveLength(1);
});

test("setting location.href is prevented and does not navigate (S4)", async ({
  appPage: page,
  electronApp: app,
}) => {
  // Wait for the main process to see the attempt, so the check does not depend on timing.
  await app.evaluate((electronMain) => {
    const contents = electronMain.BrowserWindow.getAllWindows()[0]?.webContents;
    Reflect.set(
      globalThis,
      "navigationAttempt",
      new Promise<boolean>((resolve) => {
        contents?.once("will-navigate", (event) => {
          resolve(event.defaultPrevented);
        });
      }),
    );
  });
  await page.evaluate(() => {
    window.location.href = "https://example.com/";
  });

  const wasPrevented = await app.evaluate(() => {
    const attempt: unknown = Reflect.get(globalThis, "navigationAttempt");
    return attempt;
  });

  expect(wasPrevented).toBe(true);
  expect(page.url()).toBe(APP_ENTRY_URL);
});

test("index.html is served with exactly the S3 policy", async ({
  electronApp: app,
}) => {
  const policy = await app.evaluate(async ({ net }) => {
    const response = await net.fetch("app://claude-code-app/index.html");
    return response.headers.get("content-security-policy");
  });

  expect(policy).toBe(S3_POLICY);
});

test("a path outside the renderer folder is refused with the policy attached (S2, S3)", async ({
  electronApp: app,
}) => {
  const response = await app.evaluate(async ({ net }) => {
    const result = await net.fetch(
      "app://claude-code-app/%5c..%5cmain%5cindex.js",
    );
    return {
      status: result.status,
      policy: result.headers.get("content-security-policy"),
    };
  });

  expect(response).toEqual({ status: 404, policy: S3_POLICY });
});

test("a geolocation request is denied (S5)", async ({ appPage: page }) => {
  const outcome = await page.evaluate(
    () =>
      new Promise<string>((resolve) => {
        navigator.geolocation.getCurrentPosition(
          () => {
            resolve("granted");
          },
          (error) => {
            resolve(
              error.code === error.PERMISSION_DENIED ? "denied" : "other",
            );
          },
        );
      }),
  );

  expect(outcome).toBe("denied");
});

test("a notification permission request is denied (S5)", async ({
  appPage: page,
}) => {
  const permission = await page.evaluate(() =>
    Notification.requestPermission(),
  );

  expect(permission).toBe("denied");
});

test("a second launch exits and opens no second window (S9)", async ({
  electronApp: app,
  sandbox,
}) => {
  const executable = await app.evaluate(() => process.execPath);

  const exitCode = await new Promise<number | null>((resolve, reject) => {
    const args = [".", `--user-data-dir=${sandbox.userData}`];
    const second = spawn(executable, args, {
      stdio: "ignore",
      timeout: 10_000,
    });
    second.on("error", reject);
    second.on("exit", resolve);
  });

  expect(exitCode).toBe(0);
  expect(app.windows()).toHaveLength(1);
});

test("a missing file is answered 404 with the policy attached (S2, S3)", async ({
  electronApp: app,
}) => {
  const response = await app.evaluate(async ({ net }) => {
    const result = await net.fetch("app://claude-code-app/missing.js");
    return {
      status: result.status,
      policy: result.headers.get("content-security-policy"),
    };
  });

  expect(response).toEqual({ status: 404, policy: S3_POLICY });
});

test("a path typed by the page cannot be attached (S16)", async ({
  appPage: page,
}) => {
  const result = await page.evaluate(async () => {
    const api: unknown = Reflect.get(window, "claudeCodeApp");
    const attachments: unknown = Reflect.get(Object(api), "attachments");
    const addFile: unknown = Reflect.get(Object(attachments), "addFile");
    if (typeof addFile !== "function") return null;
    const answer: unknown = await Reflect.apply(addFile, attachments, [
      { path: "C:\\Windows\\win.ini" },
    ]);
    return answer;
  });

  expect(result).toMatchObject({
    ok: false,
    error: { code: "INVALID_REQUEST" },
  });
});
