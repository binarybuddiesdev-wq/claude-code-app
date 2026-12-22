import {
  ApprovalAnswerRequestSchema,
  CHANNELS,
  ModeSetRequestSchema,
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
  handle(CHANNELS.chatsStop, ChatIdRequestSchema, ({ chatId }) =>
    Promise.resolve(chats.stop(chatId)),
  );
}
