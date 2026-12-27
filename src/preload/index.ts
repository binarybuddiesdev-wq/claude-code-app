import { contextBridge, ipcRenderer, webUtils } from "electron";
import { err, type Result } from "../shared/errors";
import {
  CHANNELS,
  ChatEventMessageSchema,
  ImportProgressSchema,
  UpdateProgressSchema,
  type Api,
} from "../shared/ipc";

// S14: only the typed functions are exposed; never ipcRenderer or a generic invoke.
function call<T>(channel: string, payload?: unknown): Promise<Result<T>> {
  return ipcRenderer.invoke(channel, payload);
}

const api: Api = {
  data: {
    export: () => call(CHANNELS.dataExport),
    size: () => call(CHANNELS.dataSize),
  },
  account: { get: () => call(CHANNELS.accountGet) },
  usage: { get: (isFresh) => call(CHANNELS.usageGet, { isFresh }) },
  preferences: {
    get: () => call(CHANNELS.preferencesGet),
    set: (change) => call(CHANNELS.preferencesSet, change),
  },
  health: { check: () => call(CHANNELS.healthCheck) },
  folders: {
    pick: () => call(CHANNELS.foldersPick),
    listRecent: () => call(CHANNELS.foldersListRecent),
    trust: (folderId) => call(CHANNELS.foldersTrust, { folderId }),
    list: () => call(CHANNELS.foldersList),
    remove: (folderId) => call(CHANNELS.foldersRemove, { folderId }),
  },
  schedules: {
    list: () => call(CHANNELS.schedulesList),
    save: (draft) => call(CHANNELS.schedulesSave, draft),
    delete: (taskId) => call(CHANNELS.schedulesDelete, { taskId }),
    run: (taskId) => call(CHANNELS.schedulesRun, { taskId }),
  },
  skills: {
    status: (isFresh) => call(CHANNELS.skillsStatus, { isFresh }),
    setUp: () => call(CHANNELS.skillsSetUp),
    decline: () => call(CHANNELS.skillsDecline),
    add: (id) => call(CHANNELS.skillsAdd, { id }),
  },
  plugins: {
    list: (isFresh) => call(CHANNELS.pluginsList, { isFresh }),
    discover: (query, isFresh) =>
      call(CHANNELS.pluginsDiscover, { query, isFresh }),
    reported: (isFresh) => call(CHANNELS.pluginsReported, { isFresh }),
    change: (change) => call(CHANNELS.pluginsChange, change),
    add: (addition) => call(CHANNELS.pluginsAdd, addition),
  },
  projects: {
    list: () => call(CHANNELS.projectsList),
    save: (draft) => call(CHANNELS.projectsSave, draft),
    delete: (projectId) => call(CHANNELS.projectsDelete, { projectId }),
  },
  sections: {
    list: () => call(CHANNELS.sectionsList),
    save: (draft) => call(CHANNELS.sectionsSave, draft),
    move: (sectionId, by) => call(CHANNELS.sectionsMove, { sectionId, by }),
    delete: (sectionId) => call(CHANNELS.sectionsDelete, { sectionId }),
  },
  updates: {
    check: () => call(CHANNELS.updatesCheck),
    download: () => call(CHANNELS.updatesDownload),
    install: () => call(CHANNELS.updatesInstall),
    onProgress: (listener) => {
      const receive = (_event: unknown, payload: unknown) => {
        const parsed = UpdateProgressSchema.safeParse(payload);
        if (parsed.success) listener(parsed.data.percent);
      };
      ipcRenderer.on(CHANNELS.updatesProgress, receive);
      return () => {
        ipcRenderer.removeListener(CHANNELS.updatesProgress, receive);
      };
    },
  },
  sessions: {
    list: () => call(CHANNELS.sessionsList),
    import: (sessionIds) => call(CHANNELS.sessionsImport, { sessionIds }),
    cancel: () => call(CHANNELS.sessionsCancel),
    onProgress: (listener) => {
      const receive = (_event: unknown, payload: unknown) => {
        const parsed = ImportProgressSchema.safeParse(payload);
        if (parsed.success) listener(parsed.data);
      };
      ipcRenderer.on(CHANNELS.sessionsProgress, receive);
      return () => {
        ipcRenderer.removeListener(CHANNELS.sessionsProgress, receive);
      };
    },
  },
  chats: {
    chooseFolder: (chatId) => call(CHANNELS.chatsChooseFolder, { chatId }),
    setFolder: (chatId, folderId) =>
      call(CHANNELS.chatsSetFolder, { chatId, folderId }),
    create: (
      folderId,
      projectId = null,
      isIncognito = false,
      heldChatId = null,
    ) =>
      call(CHANNELS.chatsCreate, {
        folderId,
        projectId,
        isIncognito,
        heldChatId,
      }),
    send: (chatId, text, attachmentIds) =>
      call(CHANNELS.chatsSend, { chatId, text, attachmentIds }),
    list: () => call(CHANNELS.chatsList),
    search: (query) => call(CHANNELS.chatsSearch, { query }),
    open: (chatId) => call(CHANNELS.chatsOpen, { chatId }),
    openWindow: (chatId) => call(CHANNELS.chatsOpenWindow, { chatId }),
    export: (chatId) => call(CHANNELS.chatsExport, { chatId }),
    files: (chatId, query) => call(CHANNELS.chatsFiles, { chatId, query }),
    rename: (chatId, title) => call(CHANNELS.chatsRename, { chatId, title }),
    delete: (chatId) => call(CHANNELS.chatsDelete, { chatId }),
    setProject: (chatId, projectId) =>
      call(CHANNELS.chatsSetProject, { chatId, projectId }),
    setSection: (chatId, sectionId) =>
      call(CHANNELS.chatsSetSection, { chatId, sectionId }),
    setFlag: (chatId, flag, value) =>
      call(CHANNELS.chatsSetFlag, { chatId, flag, value }),
    stop: (chatId) => call(CHANNELS.chatsStop, { chatId }),
    onEvent: (listener) => {
      const forward = (_event: unknown, message: unknown) => {
        const parsed = ChatEventMessageSchema.safeParse(message);
        if (parsed.success) listener(parsed.data);
      };
      ipcRenderer.on(CHANNELS.chatEvent, forward);
      return () => {
        ipcRenderer.removeListener(CHANNELS.chatEvent, forward);
      };
    },
  },
  attachments: {
    pick: () => call(CHANNELS.attachmentsPick),
    preview: (attachmentId, chatId) =>
      call(CHANNELS.attachmentsPreview, { attachmentId, chatId }),
    save: (attachmentId, chatId) =>
      call(CHANNELS.attachmentsSave, { attachmentId, chatId }),
    open: (attachmentId, chatId) =>
      call(CHANNELS.attachmentsOpen, { attachmentId, chatId }),
    reveal: (attachmentId, chatId) =>
      call(CHANNELS.attachmentsReveal, { attachmentId, chatId }),
    addFile: async (file) => {
      if (!(file instanceof File)) {
        return err("INVALID_REQUEST", "Not a file");
      }
      // Empty for a file that exists only in memory, such as a pasted picture.
      const path = webUtils.getPathForFile(file);
      return path === ""
        ? call(CHANNELS.attachmentsAddBytes, {
            name: file.name,
            bytes: new Uint8Array(await file.arrayBuffer()),
          })
        : call(CHANNELS.attachmentsAddPath, { path });
    },
    remove: (attachmentId) =>
      call(CHANNELS.attachmentsRemove, { attachmentId }),
  },
  steps: {
    openInEditor: (chatId, toolUseId) =>
      call(CHANNELS.stepsOpenInEditor, { chatId, toolUseId }),
    read: (chatId, toolUseId) =>
      call(CHANNELS.stepsRead, { chatId, toolUseId }),
  },
  undo: {
    preview: (chatId, checkpoint) =>
      call(CHANNELS.undoPreview, { chatId, checkpoint }),
    run: (chatId, checkpoint) => call(CHANNELS.undoRun, { chatId, checkpoint }),
  },
  approvals: {
    currentFile: (chatId, requestId) =>
      call(CHANNELS.approvalsFile, { chatId, requestId }),
    answer: (chatId, requestId, decision) =>
      call(CHANNELS.approvalsAnswer, { chatId, requestId, decision }),
  },
  mode: {
    get: () => call(CHANNELS.modeGet),
    set: (mode) => call(CHANNELS.modeSet, { mode }),
  },
  model: {
    get: () => call(CHANNELS.modelGet),
    list: () => call(CHANNELS.modelList),
    set: (model, chatId) => call(CHANNELS.modelSet, { model, chatId }),
  },
  connectors: {
    list: (chatId) => call(CHANNELS.connectorsList, { chatId }),
    switch: (chatId, name, isOn) =>
      call(CHANNELS.connectorsSwitch, { chatId, name, isOn }),
  },
  effort: {
    get: () => call(CHANNELS.effortGet),
    set: (effort, chatId) => call(CHANNELS.effortSet, { effort, chatId }),
  },
  theme: {
    get: () => call(CHANNELS.themeGet),
    set: (theme) => call(CHANNELS.themeSet, { theme }),
  },
  shell: {
    openDataFolder: () => call(CHANNELS.openDataFolder),
    showClaudeSettings: () => call(CHANNELS.showClaudeSettings),
    openExternal: (url) => call(CHANNELS.openExternal, { url }),
    copyText: (text) => call(CHANNELS.copyText, { text }),
  },
};

contextBridge.exposeInMainWorld("claudeCodeApp", api);
