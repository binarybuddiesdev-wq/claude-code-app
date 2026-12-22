import {
  ApprovalAnswerRequestSchema,
  ApprovalFileRequestSchema,
  CHANNELS,
  EffortSetRequestSchema,
  ModeSetRequestSchema,
  ModelSetRequestSchema,
  NoRequestSchema,
  ChatCreateRequestSchema,
  ChatIdRequestSchema,
  SendRequestSchema,
} from "../../shared/ipc";
import type { ChatService } from "../services/chat-service";
import type { Handle } from "./register";

export function registerChatChannels(handle: Handle, chats: ChatService): void {
  handle(CHANNELS.chatsCreate, ChatCreateRequestSchema, ({ folderId }) =>
    chats.create(folderId),
  );
  handle(CHANNELS.chatsSend, SendRequestSchema, ({ chatId, text }) =>
    Promise.resolve(chats.send(chatId, text)),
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
