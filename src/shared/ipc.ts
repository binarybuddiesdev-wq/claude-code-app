/** Channel names, payload schemas and the typed Api (02-ARCHITECTURE §5). */
import type { SkillsStatus } from "./skills";
import { z } from "zod";
import {
  ChatEventSchema,
  ApprovalDecisionSchema,
  type ApprovalDecision,
  type Attachment,
  type AttachmentPreview,
  type ChatEvent,
  type ChatStatus,
  PermissionModeSchema,
  type PermissionMode,
  ThemeSchema,
  type Theme,
  ModelChoiceSchema,
  type ModelChoice,
  EffortChoiceSchema,
  type EffortChoice,
  type Catalog,
} from "./chat";
import type { Preferences } from "./preferences";
import type { AppError, Result, AppErrorCode } from "./errors";
import { SECTION_NAME_LENGTH, type Section } from "./sections";

export const CHANNELS = {
  healthCheck: "health:check",
  foldersPick: "folders:pick",
  foldersListRecent: "folders:list-recent",
  foldersTrust: "folders:trust",
  foldersList: "folders:list",
  foldersRemove: "folders:remove",
  showClaudeSettings: "shell:show-claude-settings",
  chatsCreate: "chats:create",
  chatsSend: "chats:send",
  chatsStop: "chats:stop",
  chatsList: "chats:list",
  chatsSearch: "chats:search",
  chatsOpen: "chats:open",
  chatsRename: "chats:rename",
  chatsDelete: "chats:delete",
  chatsExport: "chats:export",
  chatsFiles: "chats:files",
  stepsOpenInEditor: "steps:open-in-editor",
  stepsRead: "steps:read",
  undoPreview: "undo:preview",
  undoRun: "undo:run",
  chatsSetFlag: "chats:set-flag",
  chatsChooseFolder: "chats:choose-folder",
  chatsSetFolder: "chats:set-folder",
  updatesCheck: "updates:check",
  updatesDownload: "updates:download",
  updatesInstall: "updates:install",
  updatesProgress: "updates:progress",
  sessionsList: "sessions:list",
  sessionsImport: "sessions:import",
  sessionsCancel: "sessions:cancel",
  sessionsProgress: "sessions:progress",
  chatsSetProject: "chats:set-project",
  chatsSetSection: "chats:set-section",
  sectionsList: "sections:list",
  sectionsSave: "sections:save",
  sectionsMove: "sections:move",
  sectionsDelete: "sections:delete",
  pluginsList: "plugins:list",
  pluginsDiscover: "plugins:discover",
  pluginsReported: "plugins:reported",
  pluginsChange: "plugins:change",
  pluginsAdd: "plugins:add",
  skillsStatus: "skills:status",
  skillsSetUp: "skills:set-up",
  skillsDecline: "skills:decline",
  skillsAdd: "skills:add",
  schedulesList: "schedules:list",
  schedulesSave: "schedules:save",
  schedulesDelete: "schedules:delete",
  schedulesRun: "schedules:run",
  projectsList: "projects:list",
  projectsSave: "projects:save",
  projectsDelete: "projects:delete",
  attachmentsPick: "attachments:pick",
  attachmentsAddPath: "attachments:add-path",
  attachmentsAddBytes: "attachments:add-bytes",
  attachmentsRemove: "attachments:remove",
  attachmentsPreview: "attachments:preview",
  attachmentsSave: "attachments:save",
  attachmentsReveal: "attachments:reveal",
  attachmentsOpen: "attachments:open",
  approvalsAnswer: "approvals:answer",
  approvalsFile: "approvals:current-file",
  modeGet: "mode:get",
  modeSet: "mode:set",
  modelGet: "model:get",
  modelSet: "model:set",
  modelList: "model:list",
  connectorsList: "connectors:list",
  connectorsSwitch: "connectors:switch",
  effortGet: "effort:get",
  effortSet: "effort:set",
  usageGet: "usage:get",
  dataExport: "data:export",
  dataSize: "data:size",
  accountGet: "account:get",
  preferencesGet: "preferences:get",
  preferencesSet: "preferences:set",
  themeGet: "theme:get",
  themeSet: "theme:set",
  openDataFolder: "shell:open-data-folder",
  openExternal: "shell:open-external",
  copyText: "shell:copy-text",
  chatsOpenWindow: "chats:open-window",
  chatEvent: "chat:event",
} as const;

export const NoRequestSchema = z.undefined();
export const FolderIdRequestSchema = z.strictObject({ folderId: z.uuid() });
/** Null: no folder chosen (F1). */
export const ChatCreateRequestSchema = z.strictObject({
  folderId: z.uuid().nullable(),
  projectId: z.uuid().nullable().default(null),
  isIncognito: z.boolean().default(false),
  /** The waiting chat to use again if it still fits (02 §3). */
  heldChatId: z.uuid().nullable().default(null),
});
export const ProjectSaveRequestSchema = z.strictObject({
  /** Null makes a new project. */
  projectId: z.uuid().nullable(),
  name: z.string().trim().min(1).max(100),
  instructions: z.string().max(20_000),
  folderId: z.uuid().nullable(),
});
export type ProjectDraft = z.infer<typeof ProjectSaveRequestSchema>;
export const ProjectIdRequestSchema = z.strictObject({ projectId: z.uuid() });
export const ChatIdRequestSchema = z.strictObject({ chatId: z.uuid() });
export const ChatFilesRequestSchema = z.strictObject({
  chatId: z.uuid(),
  query: z.string().max(100),
});

export const StepRequestSchema = z.strictObject({
  chatId: z.uuid(),
  toolUseId: z.string().min(1).max(200),
});

export const UndoRequestSchema = z.strictObject({
  chatId: z.uuid(),
  checkpoint: z.uuid(),
});

/** What Undo would do: the files it would change, and those that stop it (F49). */
export interface UndoPreview {
  readonly files: readonly string[];
  readonly blocked: readonly string[];
}

export const SendRequestSchema = z
  .strictObject({
    chatId: z.uuid(),
    text: z.string().max(1_000_000),
    attachmentIds: z.array(z.uuid()).max(10),
  })
  .refine((send) => send.text.trim() !== "" || send.attachmentIds.length > 0);
/** The preload fills the path from a real dropped or picked file. */
export const AttachmentPathRequestSchema = z.strictObject({
  path: z.string().min(1).max(32_767),
});
export const AttachmentBytesRequestSchema = z.strictObject({
  name: z.string().min(1).max(255),
  bytes: z
    .instanceof(Uint8Array)
    .refine((bytes) => bytes.length <= 20 * 1024 * 1024),
});
export const AttachmentIdRequestSchema = z.strictObject({
  attachmentId: z.uuid(),
});

/** With `chatId`, the file of a message already sent in that chat. */
export const AttachmentCopyRequestSchema = z.strictObject({
  attachmentId: z.uuid(),
  chatId: z.uuid().optional(),
});

export const MadeFileRequestSchema = z.strictObject({
  attachmentId: z.uuid(),
  chatId: z.uuid(),
});

/** What a choice of several files gave. */
export interface PickedAttachments {
  readonly added: readonly Attachment[];
  readonly errors: readonly AppError[];
}
/** A terminal session that can be imported (F34). */
export interface ImportableSession {
  readonly sessionId: string;
  readonly title: string;
  readonly folder: string;
  readonly updatedAt: string;
  readonly isTooLarge: boolean;
}

export interface ImportReport {
  readonly imported: number;
  readonly failed: readonly {
    readonly title: string;
    readonly code: AppErrorCode;
  }[];
}

export interface ImportProgress {
  readonly done: number;
  readonly total: number;
}

export const UpdateProgressSchema = z.strictObject({
  percent: z.number().min(0).max(100),
});

export const ImportProgressSchema = z.strictObject({
  done: z.number().int(),
  total: z.number().int(),
});
export const SessionsImportRequestSchema = z.strictObject({
  sessionIds: z.array(z.uuid()).min(1).max(10_000),
});
export const ChatFolderRequestSchema = z.strictObject({
  chatId: z.uuid(),
  folderId: z.uuid(),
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
export const ThemeSetRequestSchema = z.strictObject({ theme: ThemeSchema });
export const ModeSetRequestSchema = z.strictObject({
  mode: PermissionModeSchema,
});
export const ModelSetRequestSchema = z.strictObject({
  model: ModelChoiceSchema,
  chatId: z.uuid().nullable(),
});
export const ConnectorListRequestSchema = z.strictObject({
  chatId: z.uuid(),
});
export const ConnectorSwitchRequestSchema = z.strictObject({
  chatId: z.uuid(),
  name: z.string().min(1).max(200),
  isOn: z.boolean(),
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

/** F15. */
export const CHAT_FLAGS = ["isPinned", "isArchived", "isUnread"] as const;
export type ChatFlag = (typeof CHAT_FLAGS)[number];
export const ChatFlagRequestSchema = z.strictObject({
  chatId: z.uuid(),
  flag: z.enum(CHAT_FLAGS),
  value: z.boolean(),
});

export interface ChatSummary extends Readonly<Record<ChatFlag, boolean>> {
  /** Copied from a terminal session (F34). */
  readonly isImported?: boolean;
  readonly chatId: string;
  readonly title: string;
  readonly updatedAt: string;
  readonly createdAt: string;
  /** Started by a scheduled task (F21). */
  readonly isScheduled: boolean;
  readonly projectId: string | null;
  /** May name a section since deleted, which counts as none (F32). */
  readonly sectionId: string | null;
}

/** F32. */
export const SectionSaveRequestSchema = z.strictObject({
  /** Null makes a new section. */
  sectionId: z.uuid().nullable(),
  name: z.string().trim().min(1).max(SECTION_NAME_LENGTH),
});
export type SectionDraft = z.infer<typeof SectionSaveRequestSchema>;
export const SectionIdRequestSchema = z.strictObject({ sectionId: z.uuid() });
export const SectionMoveRequestSchema = z.strictObject({
  sectionId: z.uuid(),
  by: z.union([z.literal(-1), z.literal(1)]),
});
export const ChatSectionRequestSchema = z.strictObject({
  chatId: z.uuid(),
  sectionId: z.uuid().nullable(),
});

export const ChatProjectRequestSchema = z.strictObject({
  chatId: z.uuid(),
  projectId: z.uuid().nullable(),
});

export const REPEATS = ["hourly", "daily", "weekly"] as const;
export const ScheduleSaveRequestSchema = z.strictObject({
  /** Null makes a new task. */
  taskId: z.uuid().nullable(),
  name: z.string().trim().min(1).max(100),
  prompt: z.string().trim().min(1).max(20_000),
  folderId: z.uuid().nullable(),
  every: z.enum(REPEATS),
  /** Local time, "HH:MM"; an hourly task uses the minutes only. */
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  /** 0 is Sunday; read for a weekly task only. */
  weekday: z.number().int().min(0).max(6),
  isOn: z.boolean(),
});
export type ScheduleDraft = z.infer<typeof ScheduleSaveRequestSchema>;
export const ScheduleIdRequestSchema = z.strictObject({ taskId: z.uuid() });

/** F21. */
export interface ScheduledTask extends Readonly<
  Omit<ScheduleDraft, "taskId" | "folderId">
> {
  readonly taskId: string;
  readonly folder: Folder | null;
  readonly nextRunAt: string;
  readonly lastRunAt: string | null;
  /** Why the last run could not start. */
  readonly lastError: AppErrorCode | null;
}

/** F20. */
/** False gives the last answer at once; true asks Claude Code again. */
export const PluginDiscoverRequestSchema = z.strictObject({
  /** Words to find among the plugins that can be installed. */
  query: z.string().max(200),
  isFresh: z.boolean(),
});
export const ReportedRequestSchema = z.strictObject({ isFresh: z.boolean() });
export const PluginChangeSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("plugin"),
    action: z.enum(["enable", "disable", "install", "uninstall", "update"]),
    id: z.string().min(1).max(200),
  }),
  z.strictObject({
    kind: z.literal("connector"),
    action: z.enum(["login", "remove"]),
    id: z.string().min(1).max(200),
  }),
]);
export type PluginChange = z.infer<typeof PluginChangeSchema>;

/** S16's one exception: nothing but `https`, so nothing that could be a command. */
const HttpsUrlSchema = z
  .url({ protocol: /^https$/ })
  .max(2000)
  // A plain host, so normalising it cannot produce other characters, and no user
  // name, password or spaces.
  .regex(/^https:\/\/([a-z0-9.-]+|\[[0-9a-f:.]+\])(:\d+)?([/?#]\S*)?$/i)
  // Claude Code fills in `${NAME}` from the environment, which would send it there.
  .refine((url) => !url.includes("${"));
export const SkillsAddSchema = z.strictObject({
  id: z.string().min(1).max(200),
});

export const PluginAddSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("connector"),
    name: z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/),
    url: HttpsUrlSchema,
  }),
  z.strictObject({ kind: z.literal("marketplace"), url: HttpsUrlSchema }),
]);
export type PluginAddition = z.infer<typeof PluginAddSchema>;

export type InstalledList = readonly {
  readonly id: string;
  readonly name: string;
  readonly source: string;
  readonly version: string;
  readonly isEnabled: boolean;
  /** False for one set by an organization or synced from the account. */
  readonly canChange: boolean;
  /** A data address; absent when the plugin ships none. */
  readonly icon?: string;
}[];

/** The most installed of those that match, at most 40. */
export type DiscoverList = readonly {
  readonly id: string;
  readonly name: string;
  readonly source: string;
  readonly description: string;
  readonly installs: number;
}[];

/** What `claude auth status` says about the sign-in (F28). Never a token. */
export interface Account {
  readonly isSignedIn: boolean;
  readonly email: string | null;
  readonly organization: string | null;
  readonly organizationId: string | null;
  readonly plan: string | null;
}

/** The plan's limits, as Claude Code reports them (F25). */
export interface Usage {
  /** Such as "pro" or "team"; null when Claude Code does not say. */
  readonly plan: string | null;
  /** Empty when the sign-in has no plan limits, such as an API key. */
  readonly limits: readonly {
    readonly kind: "session" | "weekly" | "other";
    /** A model the limit is for, when it is not for all. */
    readonly scope: string | null;
    readonly percent: number;
    readonly resetsAt: string | null;
  }[];
  readonly asOf: string;
}

export interface Reported {
  readonly connectors: readonly {
    readonly name: string;
    readonly status: string;
    /** Added by the user, so it can be removed. */
    readonly canRemove: boolean;
  }[];
  readonly skills: readonly {
    readonly name: string;
    readonly description: string;
  }[];
}

/** F19. */
export interface Project {
  readonly projectId: string;
  readonly name: string;
  readonly instructions: string;
  readonly folder: Folder | null;
  readonly updatedAt: string;
}

/** A saved chat as the window needs it to show it again (F9). */
export interface OpenedChat {
  readonly title: string;
  /** Null: the app's workspace. */
  readonly folderId: string | null;
  /** Where the chat works, for showing only; absent for the app's workspace. */
  readonly folderPath?: string;
  readonly events: readonly ChatEvent[];
  readonly status: ChatStatus;
  readonly mode: PermissionMode;
  /** The session or the folder is gone, so it cannot be continued. */
  readonly isReadOnly: boolean;
  /** An imported chat that waits for a folder; where the session was held (F34). */
  readonly wantedFolder?: string;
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
  /** Of claude.exe, shown in Settings. */
  readonly path: string;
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
  readonly data: {
    /** Asks for a folder and writes chats and projects there. */
    export(): Promise<Result<{ isSaved: boolean }>>;
    /** Bytes taken by chats and attachments. */
    size(): Promise<Result<number>>;
  };
  readonly account: { get(): Promise<Result<Account>> };
  readonly usage: {
    /** False gives the last figures at once; true asks Claude Code again. */
    get(isFresh: boolean): Promise<Result<Usage>>;
  };
  readonly preferences: {
    get(): Promise<Result<Preferences & { readonly appVersion: string }>>;
    set(change: Partial<Preferences>): Promise<Result<void>>;
  };
  readonly folders: {
    /** Null when the dialog is cancelled. */
    pick(): Promise<Result<Folder | null>>;
    listRecent(): Promise<Result<readonly Folder[]>>;
    trust(folderId: string): Promise<Result<Folder>>;
    /** Every folder the app knows, most recently used first. */
    list(): Promise<Result<readonly Folder[]>>;
    /** Takes it off the app's lists; nothing on disk changes. */
    remove(folderId: string): Promise<Result<void>>;
  };
  readonly schedules: {
    list(): Promise<Result<readonly ScheduledTask[]>>;
    save(draft: ScheduleDraft): Promise<Result<void>>;
    delete(taskId: string): Promise<Result<void>>;
    run(taskId: string): Promise<Result<void>>;
  };
  readonly skills: {
    status(isFresh: boolean): Promise<Result<SkillsStatus>>;
    setUp(): Promise<Result<SkillsStatus>>;
    decline(): Promise<Result<SkillsStatus>>;
    add(id: string): Promise<Result<SkillsStatus>>;
  };
  readonly plugins: {
    list(isFresh: boolean): Promise<Result<InstalledList>>;
    discover(query: string, isFresh: boolean): Promise<Result<DiscoverList>>;
    reported(isFresh: boolean): Promise<Result<Reported>>;
    change(change: PluginChange): Promise<Result<void>>;
    /** Asks in a Windows dialog first; false when the user said no. */
    add(addition: PluginAddition): Promise<Result<boolean>>;
  };
  readonly projects: {
    list(): Promise<Result<readonly Project[]>>;
    save(draft: ProjectDraft): Promise<Result<Project>>;
    delete(projectId: string): Promise<Result<void>>;
  };
  readonly sections: {
    /** In the user's order. */
    list(): Promise<Result<readonly Section[]>>;
    save(draft: SectionDraft): Promise<Result<Section>>;
    /** One place up (-1) or down (1). */
    move(sectionId: string, by: -1 | 1): Promise<Result<void>>;
    /** Its chats are kept. */
    delete(sectionId: string): Promise<Result<void>>;
  };
  readonly updates: {
    /** The newer version, or null when this is the newest (F37). */
    check(): Promise<Result<string | null>>;
    download(): Promise<Result<void>>;
    /** Closes the app and installs. */
    install(): Promise<Result<void>>;
    /** Returns the function that stops listening. */
    onProgress(listener: (percent: number) => void): () => void;
  };
  readonly sessions: {
    /** Terminal sessions not yet imported, latest first. */
    list(): Promise<Result<readonly ImportableSession[]>>;
    import(sessionIds: readonly string[]): Promise<Result<ImportReport>>;
    /** Keeps the finished ones. */
    cancel(): Promise<Result<void>>;
    /** Returns the function that stops listening. */
    onProgress(listener: (progress: ImportProgress) => void): () => void;
  };
  readonly connectors: {
    /** As the chat's Claude Code has them; empty when none runs. */
    list(chatId: string): Promise<Result<Reported["connectors"]>>;
    /** Off or on for the chat's folder; Claude Code keeps the choice. */
    switch(chatId: string, name: string, isOn: boolean): Promise<Result<void>>;
  };
  readonly chats: {
    /** The Windows folder dialog, opened where the session was held (F34). */
    chooseFolder(chatId: string): Promise<Result<Folder | null>>;
    setFolder(chatId: string, folderId: string): Promise<Result<void>>;
    create(
      folderId: string | null,
      projectId?: string | null,
      isIncognito?: boolean,
      heldChatId?: string | null,
    ): Promise<Result<{ readonly chatId: string }>>;
    send(
      chatId: string,
      text: string,
      attachmentIds: readonly string[],
    ): Promise<Result<void>>;
    stop(chatId: string): Promise<Result<void>>;
    /** Newest first. */
    list(): Promise<Result<readonly ChatSummary[]>>;
    search(query: string): Promise<Result<readonly ChatSummary[]>>;
    open(chatId: string): Promise<Result<OpenedChat>>;
    /** A window of its own for a saved chat; focused if already open. */
    openWindow(chatId: string): Promise<Result<void>>;
    /** Saves the chat as a markdown file the user picks (F43). */
    export(chatId: string): Promise<Result<void>>;
    /** Files of the chat's folder whose path has `query`, relative to it (F45). */
    files(chatId: string, query: string): Promise<Result<readonly string[]>>;
    rename(chatId: string, title: string): Promise<Result<void>>;
    delete(chatId: string): Promise<Result<void>>;
    setProject(chatId: string, projectId: string | null): Promise<Result<void>>;
    setSection(chatId: string, sectionId: string | null): Promise<Result<void>>;
    setFlag(
      chatId: string,
      flag: ChatFlag,
      value: boolean,
    ): Promise<Result<void>>;
    /** Returns the function that stops listening. */
    onEvent(listener: (message: ChatEventMessage) => void): () => void;
  };
  readonly attachments: {
    pick(): Promise<Result<PickedAttachments>>;
    /** A dropped or pasted file from disk. */
    /** Takes a DOM `File`; `shared/` has no DOM types, so the preload checks it. */
    addFile(file: object): Promise<Result<Attachment>>;
    remove(attachmentId: string): Promise<Result<void>>;
    preview(
      attachmentId: string,
      chatId?: string,
    ): Promise<Result<AttachmentPreview>>;
    /** Writes a copy where the user says; cancelling is not an error. */
    save(attachmentId: string, chatId?: string): Promise<Result<void>>;
    /** Opens a file Claude made in the program Windows uses for it (S13). */
    open(attachmentId: string, chatId: string): Promise<Result<void>>;
    /** Shows a file Claude made where it lies; nothing is opened (S13, S49). */
    reveal(attachmentId: string, chatId: string): Promise<Result<void>>;
  };
  readonly steps: {
    /** Opens the file a step worked on in a text editor (F46). */
    openInEditor(chatId: string, toolUseId: string): Promise<Result<void>>;
    /** The text of the file a step worked on, as it is now (F47). */
    read(
      chatId: string,
      toolUseId: string,
    ): Promise<Result<{ content: string }>>;
  };
  readonly undo: {
    preview(chatId: string, checkpoint: string): Promise<Result<UndoPreview>>;
    run(chatId: string, checkpoint: string): Promise<Result<void>>;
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
  readonly theme: {
    get(): Promise<Result<Theme>>;
    set(theme: Theme): Promise<Result<void>>;
  };
  readonly shell: {
    openDataFolder(): Promise<Result<void>>;
    /** Shows Claude Code's settings.json in Explorer (S16). */
    showClaudeSettings(): Promise<Result<void>>;
    openExternal(url: string): Promise<Result<void>>;
    copyText(text: string): Promise<Result<void>>;
  };
}
