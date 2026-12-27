import { existsSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import {
  app,
  BrowserWindow,
  clipboard,
  dialog,
  globalShortcut,
  ipcMain,
  Menu,
  nativeImage,
  nativeTheme,
  powerSaveBlocker,
  net,
  protocol,
  session,
  shell,
  type IpcMainInvokeEvent,
} from "electron";
import { slowIpc } from "../../tests/fakes/slow-ipc";
import { scriptedTransports } from "../../tests/fakes/scripted-transport";
import type { Theme } from "../shared/chat";
import { DEFAULT_PREFERENCES, type Preferences } from "../shared/preferences";
import { CHANNELS } from "../shared/ipc";
import { ChatWindows } from "./platform/chat-windows";
import { claudeSettingsFile } from "./claude/env";
import { createSetupStamp } from "./claude/setup-stamp";
import { createClaudeLocator } from "./claude/locate";
import { DefaultSessionManager } from "./claude/manager";
import { createTransportFactory } from "./claude/transport";
import { registerChatChannels } from "./ipc/chats";
import { exportChat } from "./services/chat-export";
import { suggestedName } from "./attachments/safe-name";
import { registerFolderChannels } from "./ipc/folders";
import { createCommandRunner, createInventoryReader } from "./claude/inventory";
import { createSkillSource } from "./claude/skill-source";
import { registerSkillChannels } from "./ipc/skills";
import { createGitFinder } from "./platform/find-git";
import { SkillsService } from "./services/skills-service";
import { FileSkillsStore } from "./store/skills-store";
import { scriptedSkills } from "../../tests/fakes/scripted-skills";
import { createPluginCache } from "./store/plugin-cache";
import { readPluginIcon } from "./attachments/plugin-icon";
import { registerPluginChannels } from "./ipc/plugins";
import { registerScheduleChannels } from "./ipc/schedules";
import { ScheduleService } from "./services/schedule-service";
import { FileScheduleStore } from "./store/schedule-store";
import { registerProjectChannels } from "./ipc/projects";
import { FileProjectStore } from "./store/project-store";
import { FileSectionStore } from "./store/section-store";
import { SectionService } from "./services/section-service";
import { registerSectionChannels } from "./ipc/sections";
import { ProjectService } from "./services/project-service";
import { registerHealthChannels } from "./ipc/health";
import { createHandle } from "./ipc/register";
import { registerShellChannels } from "./ipc/shell";
import { registerPreferenceChannels } from "./ipc/preferences";
import { createBackground } from "./platform/background";
import { createDataFiles } from "./platform/data-files";
import { bundledPython } from "./platform/bundled-python";
import { addTrayIcon } from "./platform/tray";
import { menuTemplate } from "./platform/menu";
import { registerDataChannels } from "./ipc/data";
import { registerSessionChannels } from "./ipc/sessions";
import { registerUpdateChannels } from "./ipc/updates";
import electronUpdater from "electron-updater";
import { createUpdates } from "./platform/updater";
import { scriptedUpdates } from "../../tests/fakes/scripted-updates";
import { ImportService } from "./services/import-service";
import { createTerminalSessions } from "./claude/terminal-sessions";
import { claudeFolder } from "./claude/env";
import { DataService } from "./services/data-service";
import { notify } from "./platform/notify";
import { registerThemeChannels } from "./ipc/theme";
import { FileAttachments } from "./attachments/files";
import { madeSince } from "./attachments/made-files";
import { registerAttachmentChannels } from "./ipc/attachments";
import { createThumbnail } from "./platform/thumbnail";
import { systemClock, systemTimers } from "./platform/clock";
import { createDialogs } from "./platform/dialogs";
import { ConsoleLogger } from "./platform/logger";
import { createShell } from "./platform/shell";
import { createUndoBin } from "./platform/undo-bin";
import { ChatService } from "./services/chat-service";
import { FolderService } from "./services/folder-service";
import { HealthService } from "./services/health-service";
import { createTextFiles } from "./platform/text-files";
import { createEditor } from "./platform/editor";
import { launchDetached } from "./platform/launch";
import { registerStepChannels } from "./ipc/steps";
import { StepFiles } from "./services/step-files";
import { UndoService } from "./services/undo-service";
import { ChatHistory } from "./services/chat-history";
import { FileChatStore } from "./store/chat-store";
import type { EventSink } from "./ports";
import { FileFolderStore } from "./store/folder-store";
import { FileSettingsStore } from "./store/settings-store";
import { createWorkspace } from "./store/workspace";
import {
  APP_ENTRY_URL,
  APP_ORIGIN,
  APP_SCHEME_PRIVILEGES,
  applyContentSecurityPolicy,
  applyNavigationGuards,
  applyPermissionDenials,
  buildContentSecurityPolicy,
  createMainWindow,
  devServerOriginFrom,
  isDebuggingAsked,
  isTrustedSender,
  registerAppProtocol,
  titleBarColors,
} from "./security";

/** Composition root: builds every object, wires them together and starts the app. */
const ZOOM = { small: 0.9, default: 1, large: 1.15 } as const;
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

  // S7: the packaged build cannot be debugged.
  if (app.isPackaged && isDebuggingAsked(app.commandLine)) {
    app.exit(1);
    return;
  }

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
    mainWindow.show();
    mainWindow.focus();
  });
  app.on("window-all-closed", () => {
    app.quit();
  });

  // The end-to-end build swaps in a scripted claude.exe; nothing at run time can (07 §8).
  const factoryFor = (executable: string) =>
    __E2E__
      ? scriptedTransports
      : createTransportFactory(executable, process.env);
  const python = bundledPython(
    {
      isPackaged: app.isPackaged,
      resourcesPath: process.resourcesPath,
      appPath: app.getAppPath(),
    },
    existsSync,
  );
  const manager = new DefaultSessionManager(
    factoryFor,
    logger,
    systemTimers,
    python,
  );
  const locator = createClaudeLocator({
    env: process.env,
    cwd: process.cwd(),
    // The end-to-end build's claude.exe is an empty stand-in, which cannot be asked.
    ...(__E2E__ ? { readVersion: () => Promise.resolve("2.1.358") } : {}),
  });
  const folders = new FileFolderStore(
    join(app.getPath("userData"), "folders.json"),
    systemClock,
  );
  const projects = new FileProjectStore(
    join(app.getPath("userData"), "projects.json"),
    systemClock,
  );
  const sections = new FileSectionStore(
    join(app.getPath("userData"), "sections.json"),
  );
  // Read at start and after each change, so an event never waits for the disk.
  let preferences: Preferences = DEFAULT_PREFERENCES;
  /** Every window the app made: the only ones that get events or may call IPC. */
  const appWindows = (): readonly BrowserWindow[] => [
    ...(mainWindow === null ? [] : [mainWindow]),
    ...chatWindows.all(),
  ];
  const sink: EventSink = {
    emit: (chatId, event) => {
      for (const window of appWindows()) {
        window.webContents.send(CHANNELS.chatEvent, { chatId, event });
      }
      // Nothing to say while one of the chats' own windows is in front.
      const isSeen = chatWindows.all().some((window) => window.isFocused());
      if (mainWindow !== null && !isSeen) {
        notify(mainWindow, event, preferences);
      }
    },
  };
  const chatStore = new FileChatStore(join(app.getPath("userData"), "chats"));
  const history = new ChatHistory(chatStore, systemClock, sink);
  const attachments = new FileAttachments(
    join(app.getPath("userData"), "chats"),
    createThumbnail(nativeImage),
    systemClock,
  );
  // The window the user is in, which may be a chat's own.
  const dialogs = createDialogs(
    dialog,
    () => appWindows().find((window) => window.isFocused()) ?? mainWindow,
  );
  const settings = new FileSettingsStore(
    join(app.getPath("userData"), "settings.json"),
  );
  const workspace = createWorkspace(
    () => app.getPath("documents"),
    join(app.getPath("userData"), "workspace.json"),
  );
  const setup = createSetupStamp(process.env, app.getPath("home"));
  const terminalSessions = createTerminalSessions(
    claudeFolder(process.env, app.getPath("home")),
  );
  const imports = new ImportService({
    sessions: terminalSessions,
    chats: chatStore,
    folders,
    settings,
    progress: (done, total) => {
      for (const window of appWindows()) {
        window.webContents.send(CHANNELS.sessionsProgress, { done, total });
      }
    },
  });
  const chats = new ChatService({
    sessions: terminalSessions,
    attachments,
    madeSince,
    clock: systemClock,
    history,
    folders,
    projects,
    files: createTextFiles(),
    settings,
    setup,
    workspace,
    locator,
    manager,
    sink,
  });
  const allowedOrigins = [
    APP_ORIGIN,
    ...(devServerOrigin === undefined ? [] : [devServerOrigin]),
  ];
  const handle = createHandle<IpcMainInvokeEvent>({
    ipc: __E2E__
      ? slowIpc(ipcMain, Number(process.env["E2E_IPC_DELAY_MS"] ?? 0))
      : ipcMain,
    logger,
    isTrustedSender: (event) =>
      appWindows().some((window) =>
        isTrustedSender(
          event.senderFrame,
          window.webContents.mainFrame,
          allowedOrigins,
        ),
      ),
  });
  /** Main and chat windows are built here, so they are secured alike. */
  const buildWindow = () => {
    const window = createMainWindow(BrowserWindow, {
      preloadPath: join(import.meta.dirname, "../preload/index.cjs"),
      isPackaged: app.isPackaged,
      isDark: nativeTheme.shouldUseDarkColors,
    });
    applyNavigationGuards(window.webContents);
    window.webContents.on("did-finish-load", () => {
      window.webContents.setZoomFactor(ZOOM[preferences.textSize]);
    });
    window.once("ready-to-show", () => {
      window.show();
    });
    return window;
  };
  // The window names only a chat; the address is built here (S2, S16).
  const chatWindows = new ChatWindows<BrowserWindow>(
    (chatId) => {
      const window = buildWindow();
      // S23: a card that can no longer be seen is denied, by closing the window.
      window.webContents.on("render-process-gone", () => {
        window.destroy();
      });
      const url = `${devServerOrigin ?? APP_ENTRY_URL}#chat=${chatId}`;
      // Closing it while it loads rejects; that is not a bug to exit on.
      window.loadURL(url).catch(() => {
        logger.warn("app.chat_window_not_loaded", {});
      });
      return window;
    },
    (chatId) => {
      manager.find(chatId)?.denyPending();
    },
  );
  registerHealthChannels(handle, new HealthService(locator));
  registerFolderChannels(
    handle,
    new FolderService(folders, dialogs),
    (folderId) => chats.forgetFolder(folderId),
  );
  registerUpdateChannels(
    handle,
    // The end-to-end build asks no server; nothing at run time can swap this (07 §8).
    __E2E__
      ? scriptedUpdates()
      : createUpdates({
          open: () => electronUpdater.autoUpdater,
          isPackaged: app.isPackaged,
          version: app.getVersion(),
          logger,
          beforeInstall: () => dispose(),
          quit: () => {
            app.quit();
          },
        }),
    (percent) => {
      for (const window of appWindows()) {
        window.webContents.send(CHANNELS.updatesProgress, { percent });
      }
    },
  );
  registerSessionChannels(handle, {
    imports,
    chats,
    history,
    folders: new FolderService(folders, dialogs),
  });
  registerStepChannels(
    handle,
    new StepFiles({
      chats,
      files: createTextFiles(),
      editor: createEditor(process.env, existsSync, launchDetached),
    }),
    new UndoService({
      chats,
      files: createTextFiles(),
      bin: createUndoBin(
        join(app.getPath("userData"), "undo"),
        (path) => createShell(shell, clipboard).trashFile(path),
        systemClock,
      ),
      timers: systemTimers,
    }),
  );
  registerChatChannels(
    handle,
    chats,
    history,
    (chatId) => {
      chatWindows.open(chatId);
    },
    (chatId) =>
      exportChat(
        {
          store: chatStore,
          dialogs,
          files: createDataFiles(),
          nameFor: suggestedName,
        },
        chatId,
      ),
  );
  const inventory = createInventoryReader({
    locator,
    workspace,
    timers: systemTimers,
    clock: systemClock,
    factoryFor,
    icon: readPluginIcon,
    cache: createPluginCache(
      join(app.getPath("userData"), "plugin-cache.json"),
      setup,
    ),
    command: __E2E__
      ? (_executable, args) =>
          Promise.resolve(
            args[0] === "auth"
              ? '{"loggedIn":true,"email":"tester@example.test","orgName":"Sample org","orgId":"00000000-0000-4000-8000-000000000001","subscriptionType":"pro"}'
              : JSON.stringify([
                  {
                    id: "sample@market",
                    version: "1.0.0",
                    enabled: true,
                    scope: "user",
                    installPath: join(app.getPath("userData"), "sample-plugin"),
                  },
                ]),
          )
      : createCommandRunner(process.env),
  });
  registerPluginChannels(handle, inventory, dialogs, () => chats.dropWaiting());
  // The end-to-end build downloads nothing; nothing at run time can swap this (07 §8).
  const skillSource = __E2E__
    ? scriptedSkills()
    : createSkillSource({
        locator,
        workspace,
        command: createCommandRunner(process.env),
        readText: (path) => readFile(path, "utf8"),
        listFolder: (path) => readdir(path),
      });
  const skills = new SkillsService({
    source: skillSource,
    store: new FileSkillsStore(join(app.getPath("userData"), "skills.json")),
    dialogs,
    clock: systemClock,
    logger,
    hasGit: __E2E__
      ? () => Promise.resolve(true)
      : createGitFinder(process.env, existsSync),
    onChanged: () => chats.dropWaiting(),
  });
  registerSkillChannels(handle, skills);
  if (!__E2E__) {
    // Asks every hour; the service fetches at most once a day (F40).
    const check = () => {
      skills.update().catch(() => {
        logger.warn("skills.update_failed");
      });
      systemTimers.after(60 * 60 * 1000, check);
    };
    systemTimers.after(60_000, check);
  }
  // Not in the end-to-end build, where the answers are made up.
  if (!__E2E__) {
    // Late, so it does not slow the first chat (02 §3).
    systemTimers.after(30_000, () => void inventory.warm());
  }
  const schedules = new ScheduleService({
    store: new FileScheduleStore(
      join(app.getPath("userData"), "schedules.json"),
    ),
    folders,
    chats,
    clock: systemClock,
    timers: systemTimers,
  });
  registerScheduleChannels(handle, schedules);
  void schedules.start();
  registerProjectChannels(handle, new ProjectService(projects, folders));
  registerSectionChannels(handle, new SectionService(sections, history));
  const osShell = createShell(shell, clipboard);
  registerAttachmentChannels(handle, attachments, dialogs, osShell);
  const applyTheme = (theme: Theme) => {
    nativeTheme.themeSource = theme;
  };
  registerThemeChannels(handle, settings, applyTheme);
  registerShellChannels(
    handle,
    osShell,
    app.getPath("userData"),
    claudeSettingsFile(process.env, app.getPath("home")),
  );

  const showWindow = () => {
    mainWindow?.show();
    mainWindow?.focus();
  };
  let trayImage = nativeImage.createEmpty();
  let isQuitting = false;
  const background = createBackground(
    {
      addTrayIcon: () =>
        addTrayIcon(trayImage, {
          open: showWindow,
          quit: () => {
            app.quit();
          },
        }),
      registerShortcut: (keys, run) => globalShortcut.register(keys, run),
      unregisterShortcut: (keys) => {
        globalShortcut.unregister(keys);
      },
    },
    showWindow,
  );

  registerDataChannels(
    handle,
    new DataService({
      chats: chatStore,
      projects,
      sections,
      dialogs,
      files: createDataFiles(),
      clock: systemClock,
      folder: join(app.getPath("userData"), "chats"),
    }),
  );

  let awake: number | undefined;
  const keepAwake = (isWanted: boolean) => {
    if (isWanted === (awake !== undefined)) return;
    if (isWanted) awake = powerSaveBlocker.start("prevent-app-suspension");
    else if (awake !== undefined) {
      powerSaveBlocker.stop(awake);
      awake = undefined;
    }
  };
  /** F15: at start and when the choice changes. */
  const archiveQuiet = async (after: Preferences["archiveAfter"]) => {
    if (after === "never") return;
    await history.archiveInactive(Number(after), (id) => chats.isBusy(id));
  };
  void settings.get().then(({ archiveAfter }) => archiveQuiet(archiveAfter));
  const applyPreferences = async (next: Preferences) => {
    const isNewAge = next.archiveAfter !== preferences.archiveAfter;
    keepAwake(next.isKeepingAwake);
    background.apply(next);
    preferences = next;
    await chats.useMemory();
    for (const window of appWindows()) {
      window.webContents.setZoomFactor(ZOOM[next.textSize]);
    }
    // Unpackaged, this would register Electron itself to start with Windows.
    if (app.isPackaged) {
      app.setLoginItemSettings({ openAtLogin: next.isOpenAtLogin });
    }
    if (isNewAge) await archiveQuiet(next.archiveAfter);
  };
  registerPreferenceChannels(
    handle,
    settings,
    app.getVersion(),
    applyPreferences,
  );

  // S22: no claude.exe outlives the app.
  let isDisposed = false;
  let disposing: Promise<void> | undefined;
  const dispose = () => {
    // From here on, closing the window really closes it.
    isQuitting = true;
    // Or the pool could start one after the others are ended.
    chats.shutDown();
    // First, so no scheduled run starts a process after they are ended.
    disposing ??= schedules
      .stop()
      .then(() =>
        Promise.all([
          manager.disposeAll(),
          inventory.dispose(),
          skillSource.dispose(),
        ]),
      )
      .then(() => chats.close())
      .then(() => chatStore.list())
      .then(() => undefined)
      .finally(() => {
        isDisposed = true;
      });
    return disposing;
  };
  app.on("before-quit", (event) => {
    isQuitting = true;
    if (isDisposed) return;
    event.preventDefault();
    void dispose().finally(() => {
      app.quit();
    });
  });

  void app.whenReady().then(async () => {
    // Before the window, so it is never painted in the wrong theme.
    const saved = await settings.get();
    applyTheme(saved.theme);
    preferences = saved;
    // Before the window can start a chat.
    await attachments.sweep();
    keepAwake(saved.isKeepingAwake);
    trayImage = await app.getFileIcon(process.execPath);
    background.apply(saved);
    // Windows shows a notification only for a named app.
    app.setAppUserModelId("claude-code-app");
    const resetZoom = () => {
      for (const window of appWindows()) {
        window.webContents.setZoomFactor(ZOOM[preferences.textSize]);
      }
    };
    Menu.setApplicationMenu(
      Menu.buildFromTemplate(menuTemplate(app.isPackaged, resetZoom)),
    );
    applyPermissionDenials(session.defaultSession);
    session.defaultSession.setSpellCheckerEnabled(false);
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
      isDark: nativeTheme.shouldUseDarkColors,
    });
    window.webContents.on("did-finish-load", () => {
      window.webContents.setZoomFactor(ZOOM[preferences.textSize]);
    });
    nativeTheme.on("updated", () => {
      const colors = titleBarColors(nativeTheme.shouldUseDarkColors);
      for (const each of appWindows()) {
        each.setTitleBarOverlay(colors);
        each.setBackgroundColor(colors.color);
      }
    });
    mainWindow = window;
    applyNavigationGuards(window.webContents);
    // S23: a card that can no longer be seen is denied.
    window.webContents.on("render-process-gone", () => {
      void manager.disposeAll();
    });
    window.on("close", (event) => {
      if (isQuitting || !preferences.isKeptInTray) return;
      event.preventDefault();
      // S23: a card that can no longer be seen is denied.
      manager.denyPending();
      window.hide();
    });
    window.once("ready-to-show", () => {
      window.show();
    });
    window.on("closed", () => {
      mainWindow = null;
      // A chat's own window does not keep the app open on its own.
      chatWindows.closeAll();
    });

    await window.loadURL(devServerOrigin ?? APP_ENTRY_URL);
    logger.info("app.window_loaded", { isDev: devServerOrigin !== undefined });
  });
}

main();
