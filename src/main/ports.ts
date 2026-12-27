import type { SkillGroup, SkillsChoice } from "../shared/skills";
import type {
  ApprovalDecision,
  Attachment,
  AttachmentPreview,
  Catalog,
  EffortChoice,
  ChatEvent,
  ModelChoice,
  PermissionMode,
  Theme,
} from "../shared/chat";
import type { Result } from "../shared/errors";
import type {
  Folder,
  ScheduledTask,
  PluginAddition,
  PluginChange,
  DiscoverList,
  InstalledList,
  Reported,
  Usage,
  Account,
} from "../shared/ipc";

/** Values a log entry may carry: event names, IDs, timings and error codes, never chat content (S39). */
export type LogFields = Readonly<
  Record<string, string | number | boolean | null>
>;

/** Structured logging. Implementations write one entry per call and never throw. */
import type { Preferences } from "../shared/preferences";
import type { Section } from "../shared/sections";

export interface Logger {
  debug(event: string, fields?: LogFields): void;
  info(event: string, fields?: LogFields): void;
  warn(event: string, fields?: LogFields): void;
  error(event: string, fields?: LogFields): void;
}

export interface ClaudeLocator {
  /**
   * Finds claude.exe, never one inside `projectFolder` (S19): FOLDER_NOT_TRUSTED when
   * that folder holds the only one, CLAUDE_NOT_FOUND when there is none that runs.
   */
  locate(
    projectFolder?: string,
  ): Promise<Result<{ readonly path: string; readonly version: string }>>;
}

/** What one start of claude.exe for a chat needs. */
export interface SessionStart {
  readonly cwd: string;
  readonly sessionId: string;
  readonly isResume: boolean;
  /** The terminal session an imported chat starts from, as a copy (F34). */
  readonly forkFrom?: string;
  readonly mode: PermissionMode;
  readonly model: ModelChoice;
  readonly effort: EffortChoice;
  readonly addDir: string | undefined;
  /** Asked about the plan only: the user's hooks and servers are not started. */
  readonly isUsageOnly?: boolean;
  /** An incognito chat: Claude Code keeps no transcript of it (F31). */
  readonly isIncognito?: boolean;
  /** A project's standing instructions (F19). */
  readonly instructions?: string;
  /** The app's own Python, which Claude is told about (S50). */
  readonly python?: string;
  /** Claude Code neither reads nor writes its memory. */
  readonly isMemoryOff?: boolean;
}

/** Both fields are null when the process never started. */
export interface ExitInfo {
  readonly code: number | null;
  readonly signal: string | null;
}

/** One running claude.exe. Knows bytes and lines, nothing about meaning. */
export interface ProcessTransport {
  /** Queues one line for stdin; ignored once the process has gone. */
  write(line: string): void;
  onLine(listener: (line: string) => void): void;
  onStderr(listener: (text: string) => void): void;
  /** Fires once, after stdout and stderr are drained. */
  onExit(listener: (info: ExitInfo) => void): void;
  /** Ends the whole process tree (S22) and resolves when it has gone. */
  kill(): Promise<void>;
}
export type TransportFactory = (start: SessionStart) => ProcessTransport;

export type SessionState =
  "idle" | "starting" | "running" | "waiting_approval" | "stopped";

export type ImageType = "image/png" | "image/jpeg" | "image/gif" | "image/webp";

export interface OutgoingMessage {
  readonly text: string;
  /** Absolute paths of copied files, listed for Claude after the text. */
  readonly files?: readonly string[];
  /** The id Claude Code keeps the files' state under (F49). */
  readonly checkpoint?: string;
  /** What the chat shows as attached. */
  readonly attachments?: readonly Attachment[];
  readonly images: readonly {
    readonly mediaType: ImageType;
    readonly data: string;
  }[];
}

/** One chat's live conversation with Claude Code. */
export interface ChatSession {
  readonly state: SessionState;
  /** Claude Code has the session, so another start must resume it. */
  readonly isResumable: boolean;
  /** Files are being put back: the process must not be ended to make room (F49). */
  readonly isRewinding: boolean;
  /** Starts the process ahead of the first message; does nothing if it runs. */
  warm(): void;
  /** SESSION_BUSY while a turn is running. */
  send(message: OutgoingMessage): Result<void>;
  /** Interrupts the running turn and denies its open approvals. */
  stop(): void;
  /** Denies open approvals; the turn goes on (S23). */
  denyPending(): void;
  setMode(mode: PermissionMode): void;
  setModel(model: ModelChoice): void;
  setEffort(effort: EffortChoice): void;
  /** Asked once per process; empty when none is running. */
  catalog(): Promise<Catalog>;
  /** As the process has them now; empty when none is running. */
  connectors(): Promise<Reported["connectors"]>;
  /** Turns one off or on; Claude Code keeps the choice for the process's folder. */
  switchConnector(name: string, isOn: boolean): Promise<Result<void>>;
  /**
   * Puts the written files back as before that message, or with `isDryRun` only says
   * which would change. SESSION_BUSY during a turn.
   */
  rewind(
    checkpoint: string,
    isDryRun: boolean,
  ): Promise<Result<readonly string[]>>;
  /** NOT_FOUND unless the id is pending; each request is answered once (S24). */
  answerApproval(requestId: string, decision: ApprovalDecision): Result<void>;
  /** The file a pending request would change; undefined once it is answered. */
  pendingFile(requestId: string): string | undefined;
  onEvent(listener: (event: ChatEvent) => void): void;
  /** Denies open approvals and kills the process (S23). */
  dispose(): Promise<void>;
}

export interface Clock {
  now(): Date;
}

export interface Timers {
  /** Milliseconds on a clock that only moves forward. */
  now(): number;
  /** Runs `run` once after `ms`; returns the function that cancels it. */
  after(ms: number, run: () => void): () => void;
}

export interface StoredFolder extends Folder {
  readonly lastUsedAt: string;
  /** Off the app's lists; kept so its chats, projects and tasks still work. */
  readonly isRemoved?: boolean | undefined;
}

/** The folders the app knows and whether the user trusts them (S29). */
export interface FolderStore {
  list(): Promise<Result<readonly StoredFolder[]>>;
  get(folderId: string): Promise<Result<StoredFolder>>;
  /** Adds the folder, untrusted, or marks a known one as just used. */
  upsert(path: string, name: string): Promise<Result<StoredFolder>>;
  setTrusted(folderId: string): Promise<Result<StoredFolder>>;
  /** Undone by the next upsert of the same path. */
  setRemoved(folderId: string): Promise<Result<StoredFolder>>;
}

export interface Dialogs {
  /** Empty when cancelled. */
  pickFiles(): Promise<readonly string[]>;
  /** Null when cancelled; `startAt` is where the dialog opens. */
  pickFolder(startAt?: string): Promise<string | null>;
  /** Where to write a copy, the dialog asking before it replaces a file; null when cancelled. */
  pickSaveTarget(name: string): Promise<string | null>;
  /** True only when the user chose `action`. */
  confirm(question: {
    readonly message: string;
    readonly detail: string;
    readonly action: string;
  }): Promise<boolean>;
}

export interface DataFiles {
  /** Writes a new file in a folder the user picked. */
  save(folder: string, name: string, text: string): Promise<Result<void>>;
  /** Writes the file the user picked in a save dialog, replacing what is there. */
  write(path: string, text: string): Promise<Result<void>>;
  /** Bytes of every file below `folder`; 0 when there is none. */
  size(folder: string): Promise<Result<number>>;
}

export interface Workspace {
  /**
   * The folder for chats without a chosen one (F1), created when missing.
   * FOLDER_NOT_TRUSTED for one the app did not make; IO_ERROR.
   */
  ensure(): Promise<Result<string>>;
}

export interface Shell {
  /** The caller has already checked the scheme (S12). */
  openExternal(url: URL): Promise<void>;
  copyText(text: string): Promise<void>;
  /** Only for a path `Attachments.openable` gave (S13); false when Windows could not. */
  openFile(path: string): Promise<boolean>;
  /** For the app's own data folder only, never a path from a chat (S13). */
  openFolder(path: string): Promise<void>;
  /** Selects the file in Explorer, or opens its folder when there is no such file. */
  showFile(path: string): Promise<void>;
  /** Moves a file to the Recycle Bin; false when Windows could not. */
  trashFile(path: string): Promise<boolean>;
}

export interface EventSink {
  emit(chatId: string, event: ChatEvent): void;
}

export interface SessionChat {
  readonly chatId: string;
  readonly isIncognito?: boolean;
  readonly instructions?: string;
  readonly isMemoryOff?: boolean;
  readonly sessionId: string;
  readonly cwd: string;
  /** The CLI already has this session, so it is resumed (F9). */
  readonly isResume: boolean;
  readonly forkFrom?: string | undefined;
  readonly mode: PermissionMode;
  readonly model: ModelChoice;
  readonly effort: EffortChoice;
  /** The chat's attachment folder, which Claude may read. */
  readonly addDir: string | undefined;
}

export interface SessionManager {
  /** The chat's session, creating it with this executable if there is none. */
  acquire(chat: SessionChat, executable: string): ChatSession;
  find(chatId: string): ChatSession | undefined;
  /** Disposes the chat's session and forgets it. */
  release(chatId: string): Promise<void>;
  /**
   * Those waiting for a first message: never idled out or counted in the limit. One no
   * longer named is counted again. A chat may be named before it is acquired.
   */
  keep(chatIds: readonly string[]): void;
  /** Denies every open approval, when the window is put away (S23). */
  denyPending(): void;
  disposeAll(): Promise<void>;
}

export interface Settings extends Preferences {
  readonly theme: Theme;
  readonly mode: PermissionMode;
  readonly model: ModelChoice;
  readonly effort: EffortChoice;
}

/** The user's preferences, kept in settings.json. Calls run in the order made. */
export interface SettingsStore {
  /** `auto` until the user chooses; `manual`, which asks most, if unreadable. */
  get(): Promise<Settings>;
  setMode(mode: PermissionMode): Promise<Result<void>>;
  setModel(model: ModelChoice): Promise<Result<void>>;
  setEffort(effort: EffortChoice): Promise<Result<void>>;
  setTheme(theme: Theme): Promise<Result<void>>;
  setPreferences(change: Partial<Preferences>): Promise<Result<void>>;
}

export interface Editor {
  /** Shows a file in a text editor; never runs it. IO_ERROR when none starts. */
  open(path: string): Promise<Result<void>>;
}

export interface Bin {
  /**
   * Puts copies of these files, all below `folder`, in the Recycle Bin, leaving the files
   * as they are; false when it could not.
   */
  keepCopy(folder: string, paths: readonly string[]): Promise<boolean>;
}

export interface TextFiles {
  /** Null when there is no such file; an error outside `folder` or if unsafe. */
  read(folder: string, path: string): Promise<Result<string | null>>;
  isFolder(path: string): Promise<boolean>;
  /** SHA-256 of a plain file below `folder`; null when there is none; else an error. */
  digest(folder: string, path: string): Promise<Result<string | null>>;
  /** The full path of a plain file below `folder`: no link, no second hard link. */
  locate(folder: string, path: string): Promise<Result<string>>;
  /** Up to twenty files below `folder` whose path has `query`, relative, with "/". */
  list(folder: string, query: string): Promise<readonly string[]>;
}

/** A conversation held in a terminal, as listed for import (F34). */
export interface TerminalSession {
  readonly sessionId: string;
  readonly title: string;
  /** Only shown and compared: it never becomes a working folder by itself (S46). */
  readonly folder: string;
  readonly updatedAt: string;
  readonly isTooLarge: boolean;
}

/** Tells whether a session file has changed since it was copied. */
export interface FileStamp {
  readonly size: number;
  readonly mtimeMs: number;
}

export interface ReadSession extends FileStamp {
  readonly title: string;
  readonly folder: string;
  readonly events: readonly ChatEvent[];
  readonly firstAt: string | undefined;
  readonly lastAt: string | undefined;
}

/** Claude Code's session files, read only (S46). */
export interface TerminalSessions {
  /** Latest first; IO_ERROR. */
  list(): Promise<Result<readonly TerminalSession[]>>;
  /** NOT_FOUND, ATTACHMENT_TOO_LARGE or IO_ERROR. */
  read(sessionId: string): Promise<Result<ReadSession>>;
  /** Null when the file is gone or may not be opened; rejects when that cannot be told. */
  stamp(sessionId: string): Promise<FileStamp | null>;
}

/** Updates from the project's releases, each step on a click (F37, S47). */
export interface Updates {
  /** The newer version, or null when this is the newest; UPDATE_FAILED. */
  check(): Promise<Result<string | null>>;
  /** Only after a check found one. */
  download(onProgress: (percent: number) => void): Promise<Result<void>>;
  /** Quits the app and installs; does nothing before a download. */
  install(): void;
}

/** One saved chat (02 §6). */
export interface ChatRecord extends Pick<
  Settings,
  "mode" | "model" | "effort"
> {
  readonly chatId: string;
  readonly sessionId: string;
  readonly title: string;
  /** Null: the app's workspace. */
  readonly folderId: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly sessionLost: boolean;
  /** Claude Code has the session, though no reply may show it. */
  readonly isHeld?: boolean | undefined;
  readonly isPinned: boolean;
  readonly isArchived: boolean;
  readonly isUnread: boolean;
  readonly isScheduled: boolean;
  readonly projectId: string | null;
  readonly sectionId: string | null;
  /** The terminal session it was copied from, so it is not offered twice (F34). */
  readonly importedFrom: string | null;
  /** Claude Code must start from it until it has replied in the app's own session. */
  readonly copyOf: CopyOf | null;
  /** Where the session was held; no process may start while set. */
  readonly wantedFolder: string | null;
}

export interface CopyOf extends FileStamp {
  readonly sessionId: string;
}

export interface StoredTask extends Omit<ScheduledTask, "folder"> {
  readonly folderId: string | null;
  /** Its latest chat, looked at before starting another. */
  readonly lastChatId: string | null;
}

export interface ScheduleStore {
  list(): Promise<Result<readonly StoredTask[]>>;
  /** Adds the task, or replaces the one with its id. */
  put(task: StoredTask): Promise<Result<void>>;
  /** Changes a task that is still there; one since removed is not brought back. */
  update(
    taskId: string,
    change: (task: StoredTask) => StoredTask,
  ): Promise<Result<void>>;
  remove(taskId: string): Promise<Result<void>>;
}

export interface InstalledPlugin {
  readonly id: string;
  readonly version: string;
  readonly isEnabled: boolean;
  readonly scope: string;
  /** Where Claude Code installed it. */
  readonly folder?: string | undefined;
}

/** The icon a plugin ships with, as a data address; undefined when it has none. */
export type PluginIcon = (folder: string) => Promise<string | undefined>;

/** What Claude Code last said, so the page opens at once (F20). */
export interface PluginAnswers {
  readonly installed?: readonly InstalledPlugin[] | undefined;
  readonly available?: DiscoverList | undefined;
  readonly reported?: Reported | undefined;
  readonly usage?: Usage | undefined;
}

/** Changes when the user's plugins, skills or settings do (02 §3). */
export interface SetupStamp {
  read(): Promise<string>;
}

export interface PluginCache {
  /** The setup now; read before asking, so an answer is kept under what it saw. */
  setup(): Promise<string>;
  /** Everything kept, however old: for checking what a change may name (S16). */
  read(): Promise<PluginAnswers>;
  /** Without the lists kept under another setup, which may name what is gone. */
  readCurrent(): Promise<PluginAnswers>;
  write(part: PluginAnswers, setup?: string): Promise<void>;
}

export interface InventoryReader {
  installed(isFresh: boolean): Promise<Result<InstalledList>>;
  discover(query: string, isFresh: boolean): Promise<Result<DiscoverList>>;
  reported(isFresh: boolean): Promise<Result<Reported>>;
  /** Only for an item listed before; NOT_FOUND otherwise (S16). */
  change(change: PluginChange): Promise<Result<void>>;
  /** Asks in the background for what was never kept, so a page is ready when opened. */
  warm(): Promise<void>;
  /** The plan's limits (F25). No model is called. */
  usage(isFresh: boolean): Promise<Result<Usage>>;
  /** Who Claude Code is signed in as (F28). Kept nowhere. */
  account(): Promise<Result<Account>>;
  /** CHANGE_FAILED. Only for an addition the user has confirmed (S16). */
  add(addition: PluginAddition): Promise<Result<void>>;
  /** Ends what is running and refuses later calls (S22). */
  dispose(): Promise<void>;
}

export interface StoredProject {
  readonly projectId: string;
  readonly name: string;
  readonly instructions: string;
  readonly folderId: string | null;
  readonly updatedAt: string;
}

export interface ProjectStore {
  list(): Promise<Result<readonly StoredProject[]>>;
  /** NOT_FOUND for an unknown id. */
  get(projectId: string): Promise<Result<StoredProject>>;
  /** A null id makes a new project; an unknown one is NOT_FOUND. */
  save(
    draft: Omit<StoredProject, "projectId" | "updatedAt"> & {
      readonly projectId: string | null;
    },
  ): Promise<Result<StoredProject>>;
  remove(projectId: string): Promise<Result<void>>;
}

export interface SectionStore {
  list(): Promise<Result<readonly Section[]>>;
  /** Saves what `update` makes of the list; nothing when it refuses. */
  change(
    update: (sections: readonly Section[]) => Result<readonly Section[]>,
  ): Promise<Result<void>>;
}

/** The app's own history. Every call runs in the order made. */
export interface ChatStore {
  /** Newest first. */
  list(): Promise<Result<readonly ChatRecord[]>>;
  get(chatId: string): Promise<Result<ChatRecord>>;
  create(record: ChatRecord): Promise<Result<void>>;
  /** A chat with its history, whole or not at all: the entry is written last. */
  import(
    record: ChatRecord,
    events: readonly ChatEvent[],
  ): Promise<Result<void>>;
  /** Replaces the whole history; NOT_FOUND for a chat that is not saved. */
  replace(chatId: string, events: readonly ChatEvent[]): Promise<Result<void>>;
  /** NOT_FOUND for a chat that is not saved. */
  update(
    chatId: string,
    part: Partial<Omit<ChatRecord, "chatId">>,
  ): Promise<Result<void>>;
  /** Removes the chat's folder and its entry (S40); NOT_FOUND for any other id. */
  remove(chatId: string): Promise<Result<void>>;
  /** Keeps a stored kind of event; the rest are ignored. */
  append(chatId: string, event: ChatEvent): Promise<Result<void>>;
  events(chatId: string): Promise<Result<readonly ChatEvent[]>>;
  /** Chats whose title or message text holds `query`, newest first. */
  search(query: string): Promise<Result<readonly ChatRecord[]>>;
}

/** A file the user chose, by its path or by its pasted bytes. */
export type AttachmentSource =
  | { readonly path: string }
  | { readonly name: string; readonly bytes: Uint8Array };

export interface PlacedAttachments {
  readonly images: OutgoingMessage["images"][number][];
  readonly files: string[];
  readonly summaries: Attachment[];
}

/** A small data URL of an image. */
export type Thumbnail = (bytes: Uint8Array, mediaType: ImageType) => string;

/** The files of the message being written (F7, S31 to S34). Never opens one. */
export interface Attachments {
  add(source: AttachmentSource): Promise<Result<Attachment>>;
  remove(attachmentId: string): void;
  /** What a chosen file looks like, or with `chatId`, a file that chat was sent. */
  preview(
    attachmentId: string,
    chatId?: string,
  ): Promise<Result<AttachmentPreview>>;
  /** Writes such a file to the path `choose` returns, if it returns one. */
  save(
    attachmentId: string,
    choose: (name: string) => Promise<string | null>,
    chatId?: string,
  ): Promise<Result<void>>;
  /** The chat's attachment folder, made when missing. */
  folder(chatId: string): Promise<Result<string>>;
  /** Copies the chosen ones into the chat's folder, once. */
  place(
    chatId: string,
    attachmentIds: readonly string[],
  ): Promise<Result<PlacedAttachments>>;
  /** Removes the folder of a chat with no history. */
  discard(chatId: string): Promise<Result<void>>;
  /** Copies a document Claude made into the chat's folder, to preview and save (F41). */
  keep(
    chatId: string,
    path: string,
    /** Where it was looked for: a link leading out of it is refused (S49). */
    folder: string,
  ): Promise<Result<Attachment>>;
  /** The recorded place of a made file, when it is still safe to open (S13). */
  openable(chatId: string, attachmentId: string): Promise<Result<string>>;
  /** Where such a file was made, if it is still there. */
  origin(chatId: string, attachmentId: string): Promise<Result<string>>;
}

/** The documents in a folder written since a moment (F41). */
export type MadeSince = (
  folder: string,
  since: Date,
) => Promise<readonly string[]>;

/** Anthropic's skills source, through Claude Code's own commands (F40). */
export interface SkillSource {
  /** `isAdded` is false until `add`; CHANGE_FAILED if it cannot be read. */
  read(): Promise<
    Result<{
      readonly isAdded: boolean;
      readonly groups: readonly SkillGroup[];
    }>
  >;
  /** Downloads the source. Only after the user's click (S48). */
  add(): Promise<Result<void>>;
  /** Fetches its newest list; installed groups stay as they are. */
  refresh(): Promise<Result<void>>;
  /** For an id that `read` listed. */
  install(id: string): Promise<Result<void>>;
  /** True when something changed. For an id that `read` listed. */
  update(id: string): Promise<Result<boolean>>;
  /** Ends what is running and refuses later calls (S22). */
  dispose(): Promise<void>;
}

export interface SkillsRecord {
  readonly choice: SkillsChoice;
  /** Names the user has been asked about, so a removed group stays removed. */
  readonly offered: readonly string[];
  /** When an update was last tried, and last succeeded. */
  readonly checkedAt?: string | undefined;
  readonly updatedAt?: string | undefined;
}

export interface SkillsStore {
  /** "unasked" at first; "declined", which fetches nothing, if unreadable. */
  get(): Promise<SkillsRecord>;
  save(part: Partial<SkillsRecord>): Promise<Result<void>>;
}
