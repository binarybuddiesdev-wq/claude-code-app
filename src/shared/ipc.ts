/** Channel names, payload schemas and the typed Api (02-ARCHITECTURE §5). */
import { z } from "zod";
import {
  ChatEventSchema,
  ApprovalDecisionSchema,
  type ApprovalDecision,
  type ChatEvent,
  type ChatStatus,
  PermissionModeSchema,
  type PermissionMode,
  ModelChoiceSchema,
  type ModelChoice,
  EffortChoiceSchema,
  type EffortChoice,
  type Catalog,
} from "./chat";
import type { Result } from "./errors";

export const CHANNELS = {
  healthCheck: "health:check",
  foldersPick: "folders:pick",
  foldersListRecent: "folders:list-recent",
  foldersTrust: "folders:trust",
  chatsCreate: "chats:create",
  chatsSend: "chats:send",
  chatsStop: "chats:stop",
  chatsList: "chats:list",
  chatsSearch: "chats:search",
  chatsOpen: "chats:open",
  chatsRename: "chats:rename",
  chatsDelete: "chats:delete",
  approvalsAnswer: "approvals:answer",
  approvalsFile: "approvals:current-file",
  modeGet: "mode:get",
  modeSet: "mode:set",
  modelGet: "model:get",
  modelSet: "model:set",
  modelList: "model:list",
  effortGet: "effort:get",
  effortSet: "effort:set",
  openExternal: "shell:open-external",
  copyText: "shell:copy-text",
  chatEvent: "chat:event",
} as const;

export const NoRequestSchema = z.undefined();
export const FolderIdRequestSchema = z.strictObject({ folderId: z.uuid() });
/** Null: no folder chosen (F1). */
export const ChatCreateRequestSchema = z.strictObject({
  folderId: z.uuid().nullable(),
});
export const ChatIdRequestSchema = z.strictObject({ chatId: z.uuid() });
export const SendRequestSchema = z.strictObject({
  chatId: z.uuid(),
  text: z
    .string()
    .max(1_000_000)
    .refine((text) => text.trim() !== ""),
});
export const ApprovalAnswerRequestSchema = z.strictObject({
  chatId: z.uuid(),
  requestId: z.string().min(1).max(200),
  decision: ApprovalDecisionSchema,
});
export const ApprovalFileRequestSchema = z.strictObject({
  chatId: z.uuid(),
  requestId: z.string().min(1).max(200),
});
export const ModeSetRequestSchema = z.strictObject({
  mode: PermissionModeSchema,
});
export const ModelSetRequestSchema = z.strictObject({
  model: ModelChoiceSchema,
  chatId: z.uuid().nullable(),
});
export const EffortSetRequestSchema = z.strictObject({
  effort: EffortChoiceSchema,
  chatId: z.uuid().nullable(),
});
export const OpenExternalRequestSchema = z.strictObject({
  url: z.string().max(8000),
});

export const CopyTextRequestSchema = z.strictObject({
  text: z.string().max(10_000_000),
});

export interface ChatSummary {
  readonly chatId: string;
  readonly title: string;
  readonly updatedAt: string;
}

/** A saved chat as the window needs it to show it again (F9). */
export interface OpenedChat {
  readonly title: string;
  /** Null: the app's workspace. */
  readonly folderId: string | null;
  readonly events: readonly ChatEvent[];
  readonly status: ChatStatus;
  readonly mode: PermissionMode;
  /** The session or the folder is gone, so it cannot be continued. */
  readonly isReadOnly: boolean;
}

export const ChatSearchRequestSchema = z.strictObject({
  query: z.string().max(200),
});
export const ChatRenameRequestSchema = z.strictObject({
  chatId: z.uuid(),
  title: z.string().trim().min(1).max(200),
});

export const FolderSchema = z
  .object({
    folderId: z.uuid(),
    name: z.string(),
    path: z.string(),
    trusted: z.boolean(),
  })
  .readonly();
export type Folder = z.infer<typeof FolderSchema>;

export interface Health {
  readonly version: string;
  /** Older than the tested version: a warning, not a stop (F12). */
  readonly isOutdated: boolean;
}

export const ChatEventMessageSchema = z.object({
  chatId: z.string(),
  event: ChatEventSchema,
});
export type ChatEventMessage = z.infer<typeof ChatEventMessageSchema>;

/** The typed object the preload exposes as `window.claudeCodeApp`. */
export interface Api {
  readonly health: { check(): Promise<Result<Health>> };
  readonly folders: {
    /** Null when the dialog is cancelled. */
    pick(): Promise<Result<Folder | null>>;
    listRecent(): Promise<Result<readonly Folder[]>>;
    trust(folderId: string): Promise<Result<Folder>>;
  };
  readonly chats: {
    create(
      folderId: string | null,
    ): Promise<Result<{ readonly chatId: string }>>;
    send(chatId: string, text: string): Promise<Result<void>>;
    stop(chatId: string): Promise<Result<void>>;
    /** Newest first. */
    list(): Promise<Result<readonly ChatSummary[]>>;
    search(query: string): Promise<Result<readonly ChatSummary[]>>;
    open(chatId: string): Promise<Result<OpenedChat>>;
    rename(chatId: string, title: string): Promise<Result<void>>;
    delete(chatId: string): Promise<Result<void>>;
    /** Returns the function that stops listening. */
    onEvent(listener: (message: ChatEventMessage) => void): () => void;
  };
  readonly approvals: {
    currentFile(
      chatId: string,
      requestId: string,
    ): Promise<Result<{ content: string | null }>>;
    answer(
      chatId: string,
      requestId: string,
      decision: ApprovalDecision,
    ): Promise<Result<void>>;
  };
  readonly mode: {
    get(): Promise<Result<PermissionMode>>;
    set(mode: PermissionMode): Promise<Result<void>>;
  };
  readonly model: {
    get(): Promise<Result<ModelChoice>>;
    list(): Promise<Result<Catalog>>;
    set(model: ModelChoice, chatId: string | null): Promise<Result<void>>;
  };
  readonly effort: {
    get(): Promise<Result<EffortChoice>>;
    set(effort: EffortChoice, chatId: string | null): Promise<Result<void>>;
  };
  readonly shell: {
    openExternal(url: string): Promise<Result<void>>;
    copyText(text: string): Promise<Result<void>>;
  };
}
