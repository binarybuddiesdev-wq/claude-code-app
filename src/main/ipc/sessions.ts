import {
  CHANNELS,
  ChatFolderRequestSchema,
  ChatIdRequestSchema,
  NoRequestSchema,
  SessionsImportRequestSchema,
} from "../../shared/ipc";
import { err, ok } from "../../shared/errors";
import type { ChatHistory } from "../services/chat-history";
import type { ChatService } from "../services/chat-service";
import type { FolderService } from "../services/folder-service";
import type { ImportService } from "../services/import-service";
import type { Handle } from "./register";

/**
 * A folder from a session file only says where the dialog opens, and only a drive's: a
 * network path would be contacted just by being shown (S46).
 */
const startOf = (folder: string) =>
  /^[a-z]:[\\/]/i.test(folder) ? folder : undefined;

export function registerSessionChannels(
  handle: Handle,
  deps: {
    readonly imports: ImportService;
    readonly chats: ChatService;
    readonly history: ChatHistory;
    readonly folders: FolderService;
  },
): void {
  const { imports, chats, history, folders } = deps;
  handle(CHANNELS.sessionsList, NoRequestSchema, () => imports.list());
  handle(
    CHANNELS.sessionsImport,
    SessionsImportRequestSchema,
    ({ sessionIds }) => imports.import(sessionIds),
  );
  handle(CHANNELS.sessionsCancel, NoRequestSchema, () => {
    imports.cancel();
    return Promise.resolve(ok(undefined));
  });
  handle(
    CHANNELS.chatsChooseFolder,
    ChatIdRequestSchema,
    async ({ chatId }) => {
      const record = await history.get(chatId);
      if (!record.ok) return record;
      const wanted = record.value.wantedFolder;
      return wanted === null
        ? err("NOT_FOUND", "That chat has a folder")
        : folders.pick(startOf(wanted));
    },
  );
  handle(
    CHANNELS.chatsSetFolder,
    ChatFolderRequestSchema,
    ({ chatId, folderId }) => chats.setFolder(chatId, folderId),
  );
}
