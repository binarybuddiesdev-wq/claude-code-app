import { join } from "node:path";
import { app, BrowserWindow, net, protocol, session } from "electron";
import { ConsoleLogger } from "./platform/logger";
import {
  APP_ENTRY_URL,
  APP_SCHEME_PRIVILEGES,
  applyContentSecurityPolicy,
  applyNavigationGuards,
  applyPermissionDenials,
  buildContentSecurityPolicy,
  createMainWindow,
  devServerOriginFrom,
  registerAppProtocol,
} from "./security";

/** Composition root: builds every object, wires them together and starts the app. */
function main(): void {
  const logger = new ConsoleLogger(console);

  // Exceptions are bugs (07 §6). Log the name only (S39) and exit rather than run in an unknown state.
  const exitOnBug = (kind: string) => (error: unknown) => {
    logger.error(kind, {
      errorName: error instanceof Error ? error.name : typeof error,
    });
    app.exit(1);
  };
  process.on("uncaughtException", exitOnBug("main.uncaught_exception"));
  process.on("unhandledRejection", exitOnBug("main.unhandled_rejection"));

  // S9: a second launch only focuses the existing window; its arguments are never read (S8).
  if (!app.requestSingleInstanceLock()) {
    app.quit();
    return;
  }
  protocol.registerSchemesAsPrivileged([APP_SCHEME_PRIVILEGES]);

  // A compile-time constant: the packaged build cannot load the dev server whatever the environment says.
  const devServerOrigin = import.meta.env.DEV
    ? devServerOriginFrom(process.env["ELECTRON_RENDERER_URL"])
    : undefined;
  const policy = buildContentSecurityPolicy(devServerOrigin);
  let mainWindow: BrowserWindow | null = null;

  app.on("second-instance", () => {
    if (mainWindow === null) {
      return;
    }
    if (mainWindow.isMinimized()) {
      mainWindow.restore();
    }
    mainWindow.focus();
  });
  app.on("window-all-closed", () => {
    app.quit();
  });

  void app.whenReady().then(async () => {
    applyPermissionDenials(session.defaultSession);
    applyContentSecurityPolicy(session.defaultSession, policy);
    registerAppProtocol(
      protocol,
      net,
      join(import.meta.dirname, "../renderer"),
      policy,
    );

    const window = createMainWindow(BrowserWindow, {
      preloadPath: join(import.meta.dirname, "../preload/index.cjs"),
      isPackaged: app.isPackaged,
    });
    mainWindow = window;
    applyNavigationGuards(window.webContents);
    window.once("ready-to-show", () => {
      window.show();
    });
    window.on("closed", () => {
      mainWindow = null;
    });

    await window.loadURL(devServerOrigin ?? APP_ENTRY_URL);
    logger.info("app.window_loaded", { isDev: devServerOrigin !== undefined });
  });
}

main();
