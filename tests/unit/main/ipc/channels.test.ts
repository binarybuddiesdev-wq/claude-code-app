import { describe, expect, it } from "vitest";
import { registerChatChannels } from "../../../../src/main/ipc/chats";
import { registerPluginChannels } from "../../../../src/main/ipc/plugins";
import { ok } from "../../../../src/shared/errors";
import { registerScheduleChannels } from "../../../../src/main/ipc/schedules";
import { ScheduleService } from "../../../../src/main/services/schedule-service";
import { FileScheduleStore } from "../../../../src/main/store/schedule-store";
import { registerSectionChannels } from "../../../../src/main/ipc/sections";
import { SectionService } from "../../../../src/main/services/section-service";
import { FileSectionStore } from "../../../../src/main/store/section-store";
import { registerProjectChannels } from "../../../../src/main/ipc/projects";
import { ProjectService } from "../../../../src/main/services/project-service";
import { FileProjectStore } from "../../../../src/main/store/project-store";
import { registerFolderChannels } from "../../../../src/main/ipc/folders";
import { registerHealthChannels } from "../../../../src/main/ipc/health";
import { createHandle } from "../../../../src/main/ipc/register";
import { registerThemeChannels } from "../../../../src/main/ipc/theme";
import { registerShellChannels } from "../../../../src/main/ipc/shell";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ChatHistory } from "../../../../src/main/services/chat-history";
import { FileAttachments } from "../../../../src/main/attachments/files";
import { FileChatStore } from "../../../../src/main/store/chat-store";
import { registerAttachmentChannels } from "../../../../src/main/ipc/attachments";
import { DefaultSessionManager } from "../../../../src/main/claude/manager";
import { ChatService } from "../../../../src/main/services/chat-service";
import { FolderService } from "../../../../src/main/services/folder-service";
import { HealthService } from "../../../../src/main/services/health-service";
import { CHANNELS } from "../../../../src/shared/ipc";
import { FakeIpcMain } from "../../../fakes/fake-ipc-main";
import { FakeLogger } from "../../../fakes/fake-logger";
import {
  FakeSetupStamp,
  FakeDialogs,
  FakeEventSink,
  FakeFolderStore,
  FakeLocator,
  FakeShell,
  FakeWorkspace,
  FakeTimers,
  FakeClock,
  FakeTextFiles,
  FakeSettingsStore,
  FakeTerminalSessions,
} from "../../../fakes/fake-ports";
import { fakeTransports } from "../../../fakes/fake-transport";

const ID = "0f8fad5b-d9cb-469f-a165-70867728950e";

function setup() {
  const ipc = new FakeIpcMain<{ isTrusted: boolean }>();
  const logger = new FakeLogger();
  const handle = createHandle({
    ipc,
    logger,
    isTrustedSender: (event: { isTrusted: boolean }) => event.isTrusted,
  });
  const folders = new FakeFolderStore();
  const locator = new FakeLocator();
  const shell = new FakeShell();
  const manager = new DefaultSessionManager(
    () => fakeTransports().factory,
    logger,
    new FakeTimers(),
  );
  registerHealthChannels(handle, new HealthService(locator));
  const projects = new FileProjectStore(
    join(mkdtempSync(join(tmpdir(), "projects-")), "projects.json"),
    new FakeClock(),
  );
  registerProjectChannels(handle, new ProjectService(projects, folders));
  const inventory = {
    installed: () => Promise.resolve(ok([])),
    discover: () => Promise.resolve(ok([])),
    warm: () => Promise.resolve(),
    reported: () => Promise.resolve(ok({ connectors: [], skills: [] })),
    change: () => Promise.resolve(ok(undefined)),
    add: () => Promise.resolve(ok(undefined)),
    account: () => Promise.reject(new Error("unused")),
    usage: () => Promise.resolve(ok({ plan: null, limits: [], asOf: "" })),
    dispose: () => Promise.resolve(),
  };
  registerPluginChannels(handle, inventory, new FakeDialogs(), () =>
    Promise.resolve(),
  );
  registerScheduleChannels(
    handle,
    new ScheduleService({
      store: new FileScheduleStore(
        join(mkdtempSync(join(tmpdir(), "schedules-")), "schedules.json"),
      ),
      folders,
      chats: {
        isBusy: () => false,
        run: () => Promise.resolve(ok({ chatId: ID })),
      },
      clock: new FakeClock(),
      timers: new FakeTimers(),
    }),
  );
  registerFolderChannels(
    handle,
    new FolderService(folders, new FakeDialogs()),
    () => Promise.resolve(),
  );
  const sink = new FakeEventSink();
  const opened: string[] = [];
  const history = new ChatHistory(
    new FileChatStore(mkdtempSync(join(tmpdir(), "channels-"))),
    new FakeClock(),
    sink,
  );
  registerSectionChannels(
    handle,
    new SectionService(
      new FileSectionStore(
        join(mkdtempSync(join(tmpdir(), "sections-")), "sections.json"),
      ),
      history,
    ),
  );
  const attachments = new FileAttachments(
    mkdtempSync(join(tmpdir(), "attached-")),
    () => "",
    { now: () => new Date() },
  );
  registerAttachmentChannels(handle, attachments, new FakeDialogs(), {
    showFile: () => Promise.resolve(),
    openFile: () => Promise.resolve(true),
  });
  registerChatChannels(
    handle,
    new ChatService({
      madeSince: () => Promise.resolve([]),
      clock: new FakeClock(),
      setup: new FakeSetupStamp(),
      sessions: new FakeTerminalSessions(),
      attachments,
      history,
      folders,
      projects,
      workspace: new FakeWorkspace(),
      files: new FakeTextFiles(),
      settings: new FakeSettingsStore(),
      locator,
      manager,
      sink,
    }),
    history,
    (chatId) => {
      opened.push(chatId);
    },
    () => Promise.resolve(ok(undefined)),
  );
  registerThemeChannels(handle, new FakeSettingsStore(), () => {});
  registerShellChannels(handle, shell, "C:\\data", "C:\\claude\\settings.json");
  const invoke = (channel: string, payload?: unknown, isTrusted = true) =>
    ipc.invoke(channel, { isTrusted }, payload);
  return { invoke, shell, opened };
}

const CASES: [string, unknown, unknown][] = [
  [CHANNELS.healthCheck, undefined, { extra: 1 }],
  [CHANNELS.foldersPick, undefined, "C:\\anywhere"],
  [CHANNELS.foldersListRecent, undefined, 1],
  [CHANNELS.foldersTrust, { folderId: ID }, { folderId: "C:\\x" }],
  [CHANNELS.chatsCreate, { folderId: ID }, { folderId: ID, cwd: "C:\\x" }],
  [CHANNELS.schedulesList, undefined, 1],
  [
    CHANNELS.attachmentsOpen,
    { attachmentId: ID, chatId: ID },
    { attachmentId: ID, chatId: ID, path: "C:\\x.exe" },
  ],
  [
    CHANNELS.schedulesSave,
    {
      taskId: null,
      name: "Brief",
      prompt: "hi",
      folderId: null,
      every: "daily",
      time: "09:00",
      weekday: 1,
      isOn: true,
    },
    {
      taskId: null,
      name: "Brief",
      prompt: "hi",
      folderId: null,
      every: "daily",
      time: "25:00",
      weekday: 1,
      isOn: true,
    },
  ],
  [CHANNELS.schedulesDelete, { taskId: ID }, { taskId: "../x" }],
  [CHANNELS.schedulesRun, { taskId: ID }, {}],
  [CHANNELS.pluginsList, { isFresh: false }, { isFresh: false, path: "C:\\x" }],
  [
    CHANNELS.pluginsAdd,
    { kind: "marketplace", url: "https://example.com" },
    { kind: "marketplace", url: "file:///C:/x" },
  ],
  [CHANNELS.usageGet, { isFresh: true }, { isFresh: "yes" }],
  [CHANNELS.pluginsDiscover, { query: "", isFresh: false }, { query: 1 }],
  [CHANNELS.pluginsReported, { isFresh: true }, {}],
  [
    CHANNELS.pluginsChange,
    { kind: "plugin", action: "enable", id: "a@b" },
    { kind: "plugin", action: "eval", id: "a@b" },
  ],
  [CHANNELS.projectsList, undefined, { all: true }],
  [
    CHANNELS.projectsSave,
    { projectId: null, name: "Portal", instructions: "", folderId: null },
    {
      projectId: null,
      name: "Portal",
      instructions: "",
      folderId: null,
      path: "C:\\x",
    },
  ],
  [CHANNELS.sectionsList, undefined, 1],
  [
    CHANNELS.sectionsSave,
    { sectionId: null, name: "Work" },
    { sectionId: null, name: "x".repeat(51) },
  ],
  [CHANNELS.sectionsMove, { sectionId: ID, by: 1 }, { sectionId: ID, by: 9 }],
  [CHANNELS.sectionsDelete, { sectionId: ID }, { sectionId: "../x" }],
  [
    CHANNELS.chatsSetSection,
    { chatId: ID, sectionId: null },
    { chatId: ID, sectionId: "Work" },
  ],
  [CHANNELS.projectsDelete, { projectId: ID }, { projectId: "../x" }],
  [
    CHANNELS.chatsSend,
    { chatId: ID, text: "hi", attachmentIds: [] },
    { chatId: ID, text: "  ", attachmentIds: [] },
  ],
  [CHANNELS.attachmentsPick, undefined, { path: "C:\\x" }],
  [CHANNELS.attachmentsAddPath, { path: "C:\\x" }, { path: "" }],
  [
    CHANNELS.attachmentsAddBytes,
    { name: "a", bytes: new Uint8Array(1) },
    { name: "a", bytes: "text" },
  ],
  [CHANNELS.attachmentsRemove, { attachmentId: ID }, { attachmentId: "x" }],
  [CHANNELS.attachmentsPreview, { attachmentId: ID }, { attachmentId: "../x" }],
  [CHANNELS.chatsStop, { chatId: ID }, {}],
  [CHANNELS.chatsList, undefined, { folder: "C:\\x" }],
  [CHANNELS.chatsSearch, { query: "a" }, { query: 1 }],
  [CHANNELS.chatsOpen, { chatId: ID }, { chatId: "../x" }],
  [
    CHANNELS.chatsOpenWindow,
    { chatId: ID },
    { chatId: ID, url: "https://x.test" },
  ],
  [
    CHANNELS.chatsRename,
    { chatId: ID, title: "a" },
    { chatId: ID, title: " " },
  ],
  [CHANNELS.chatsExport, { chatId: ID }, { chatId: ID, path: "C:\\x.md" }],
  [
    CHANNELS.chatsFiles,
    { chatId: ID, query: "a" },
    { chatId: ID, query: "a", folder: "C:\\x" },
  ],
  [CHANNELS.chatsDelete, { chatId: ID }, { chatId: ".." }],
  [CHANNELS.openExternal, { url: "https://example.com/" }, { url: 1 }],
  [
    CHANNELS.approvalsAnswer,
    { chatId: ID, requestId: "r1", decision: { behavior: "deny" } },
    { chatId: ID, requestId: "r1", decision: { behavior: "allowForever" } },
  ],
  [CHANNELS.modeGet, undefined, "auto"],
  [CHANNELS.modeSet, { mode: "manual" }, { mode: "bypassPermissions" }],
  [CHANNELS.modelGet, undefined, "opus"],
  [
    CHANNELS.modelSet,
    { model: "opus", chatId: null },
    { model: "gpt", chatId: null },
  ],
  [CHANNELS.modelList, undefined, "opus"],
  [CHANNELS.effortGet, undefined, "low"],
  [
    CHANNELS.effortSet,
    { effort: "max", chatId: null },
    { effort: "turbo", chatId: null },
  ],
  [
    CHANNELS.approvalsFile,
    { chatId: ID, requestId: "r1" },
    { chatId: ID, requestId: "r1", path: "C:\\secret" },
  ],
  [CHANNELS.themeGet, undefined, "dark"],
  [CHANNELS.themeSet, { theme: "dark" }, { theme: "neon" }],
  [CHANNELS.openDataFolder, undefined, "C:\\Windows"],
  [CHANNELS.copyText, { text: "a" }, { text: 1 }],
];

describe.each(CASES)("channel %s", (channel, valid, malformed) => {
  it("answers a valid payload with a result", async () => {
    expect(await setup().invoke(channel, valid)).toHaveProperty("ok");
  });

  it("rejects a malformed payload (S15, S16)", async () => {
    expect(await setup().invoke(channel, malformed)).toMatchObject({
      error: { code: "INVALID_REQUEST" },
    });
  });

  it("rejects an untrusted sender (S15)", async () => {
    expect(await setup().invoke(channel, valid, false)).toMatchObject({
      error: { code: "UNTRUSTED_SENDER" },
    });
  });
});

describe("chats:open-window", () => {
  it("opens no window for a chat that is not saved (F31)", async () => {
    const { invoke, opened } = setup();

    expect(
      await invoke(CHANNELS.chatsOpenWindow, { chatId: ID }),
    ).toMatchObject({ error: { code: "NOT_FOUND" } });
    expect(opened).toEqual([]);
  });
});

describe("shell:copy-text", () => {
  it("puts exactly the given text on the clipboard", async () => {
    const { invoke, shell } = setup();

    await invoke(CHANNELS.copyText, { text: " a\n" });

    expect(shell.copied).toEqual([" a\n"]);
  });
});

describe("shell:open-external (S12)", () => {
  it.each(["https://example.com/a?b=1", "http://example.com/"])(
    "opens %s",
    async (url) => {
      const { invoke, shell } = setup();

      await invoke(CHANNELS.openExternal, { url });

      expect(shell.opened).toEqual([url]);
    },
  );

  it.each([
    "file:///C:/Windows/System32/calc.exe",
    "javascript:alert(1)",
    "data:text/html,hi",
    "ms-settings:",
    "\\\\server\\share",
    "not a url",
  ])("refuses %s", async (url) => {
    const { invoke, shell } = setup();

    expect(await invoke(CHANNELS.openExternal, { url })).toMatchObject({
      error: { code: "INVALID_REQUEST" },
    });
    expect(shell.opened).toEqual([]);
  });
});
