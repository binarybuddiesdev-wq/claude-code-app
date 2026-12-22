import { contextBridge, ipcRenderer } from "electron";
import type { Result } from "../shared/errors";
import { CHANNELS, ChatEventMessageSchema, type Api } from "../shared/ipc";

// S14: only the typed functions are exposed; never ipcRenderer or a generic invoke.
function call<T>(channel: string, payload?: unknown): Promise<Result<T>> {
  return ipcRenderer.invoke(channel, payload);
}

const api: Api = {
  health: { check: () => call(CHANNELS.healthCheck) },
  folders: {
    pick: () => call(CHANNELS.foldersPick),
    listRecent: () => call(CHANNELS.foldersListRecent),
    trust: (folderId) => call(CHANNELS.foldersTrust, { folderId }),
  },
  chats: {
    create: (folderId) => call(CHANNELS.chatsCreate, { folderId }),
    send: (chatId, text) => call(CHANNELS.chatsSend, { chatId, text }),
    list: () => call(CHANNELS.chatsList),
    search: (query) => call(CHANNELS.chatsSearch, { query }),
    open: (chatId) => call(CHANNELS.chatsOpen, { chatId }),
    rename: (chatId, title) => call(CHANNELS.chatsRename, { chatId, title }),
    delete: (chatId) => call(CHANNELS.chatsDelete, { chatId }),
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
  effort: {
    get: () => call(CHANNELS.effortGet),
    set: (effort, chatId) => call(CHANNELS.effortSet, { effort, chatId }),
  },
  shell: {
    openExternal: (url) => call(CHANNELS.openExternal, { url }),
    copyText: (text) => call(CHANNELS.copyText, { text }),
  },
};

contextBridge.exposeInMainWorld("claudeCodeApp", api);
