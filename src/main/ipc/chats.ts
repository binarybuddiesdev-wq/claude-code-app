import {
  ApprovalAnswerRequestSchema,
  ApprovalFileRequestSchema,
  CHANNELS,
  ConnectorListRequestSchema,
  ConnectorSwitchRequestSchema,
  EffortSetRequestSchema,
  ModeSetRequestSchema,
  ModelSetRequestSchema,
  NoRequestSchema,
  ChatCreateRequestSchema,
  ChatFilesRequestSchema,
  ChatFlagRequestSchema,
  ChatIdRequestSchema,
  ChatProjectRequestSchema,
  ChatRenameRequestSchema,
  ChatSearchRequestSchema,
  SendRequestSchema,
} from "../../shared/ipc";
import { err, ok, type Result } from "../../shared/errors";
import type { ChatHistory } from "../services/chat-history";
import type { ChatService } from "../services/chat-service";
import type { Handle } from "./register";

export function registerChatChannels(
  handle: Handle,
  chats: ChatService,
  history: ChatHistory,
  openWindow: (chatId: string) => void,
  exportChat: (chatId: string) => Promise<Result<void>>,
): void {
  handle(CHANNELS.chatsFiles, ChatFilesRequestSchema, ({ chatId, query }) =>
    chats.files(chatId, query),
  );
  handle(CHANNELS.chatsExport, ChatIdRequestSchema, ({ chatId }) =>
    exportChat(chatId),
  );
  handle(CHANNELS.chatsList, NoRequestSchema, () => history.list());
  handle(CHANNELS.chatsOpenWindow, ChatIdRequestSchema, async ({ chatId }) => {
    // Only a saved chat: an unknown or incognito one has no window.
    const listed = await history.list();
    if (!listed.ok) return listed;
    if (!listed.value.some((chat) => chat.chatId === chatId)) {
      return err("NOT_FOUND", "No such chat");
    }
    openWindow(chatId);
    return ok(undefined);
  });
  handle(CHANNELS.chatsSearch, ChatSearchRequestSchema, ({ query }) =>
    history.search(query),
  );
  handle(CHANNELS.chatsOpen, ChatIdRequestSchema, ({ chatId }) =>
    chats.open(chatId),
  );
  handle(CHANNELS.chatsRename, ChatRenameRequestSchema, ({ chatId, title }) =>
    history.rename(chatId, title),
  );
  handle(CHANNELS.chatsDelete, ChatIdRequestSchema, ({ chatId }) =>
    chats.delete(chatId),
  );
  handle(CHANNELS.chatsSetFlag, ChatFlagRequestSchema, (request) =>
    history.setFlag(request.chatId, request.flag, request.value),
  );
  handle(CHANNELS.chatsSetProject, ChatProjectRequestSchema, (request) =>
    chats.moveToProject(request.chatId, request.projectId),
  );
  handle(CHANNELS.chatsCreate, ChatCreateRequestSchema, (request) =>
    chats.create(
      request.folderId,
      request.projectId,
      request.isIncognito,
      request.heldChatId,
    ),
  );
  handle(
    CHANNELS.chatsSend,
    SendRequestSchema,
    ({ chatId, text, attachmentIds }) =>
      chats.send(chatId, text, attachmentIds),
  );
  handle(
    CHANNELS.approvalsAnswer,
    ApprovalAnswerRequestSchema,
    ({ chatId, requestId, decision }) =>
      Promise.resolve(chats.answer(chatId, requestId, decision)),
  );
  handle(CHANNELS.modeGet, NoRequestSchema, () => chats.getMode());
  handle(CHANNELS.modeSet, ModeSetRequestSchema, ({ mode }) =>
    chats.setMode(mode),
  );
  handle(CHANNELS.modelGet, NoRequestSchema, () => chats.getModel());
  handle(CHANNELS.modelSet, ModelSetRequestSchema, ({ model, chatId }) =>
    chats.setModel(model, chatId),
  );
  handle(CHANNELS.modelList, NoRequestSchema, () => chats.listModels());
  handle(CHANNELS.connectorsList, ConnectorListRequestSchema, ({ chatId }) =>
    chats.connectors(chatId),
  );
  handle(
    CHANNELS.connectorsSwitch,
    ConnectorSwitchRequestSchema,
    ({ chatId, name, isOn }) => chats.switchConnector(chatId, name, isOn),
  );
  handle(CHANNELS.effortGet, NoRequestSchema, () => chats.getEffort());
  handle(CHANNELS.effortSet, EffortSetRequestSchema, ({ effort, chatId }) =>
    chats.setEffort(effort, chatId),
  );
  handle(
    CHANNELS.approvalsFile,
    ApprovalFileRequestSchema,
    ({ chatId, requestId }) => chats.currentFile(chatId, requestId),
  );
  handle(CHANNELS.chatsStop, ChatIdRequestSchema, ({ chatId }) =>
    Promise.resolve(chats.stop(chatId)),
  );
}
