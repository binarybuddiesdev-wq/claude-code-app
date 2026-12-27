import type { SkillsStatus } from "../../src/shared/skills";
import {
  DEFAULT_PREFERENCES,
  type Preferences,
} from "../../src/shared/preferences";
import type { Attachment, AttachmentPreview } from "../../src/shared/chat";
import type {
  ApprovalDecision,
  Catalog,
  ChatEvent,
  EffortChoice,
  ModelChoice,
  PermissionMode,
} from "../../src/shared/chat";
import { err, ok, type Result } from "../../src/shared/errors";
import type {
  Api,
  ChatFlag,
  ChatSummary,
  OpenedChat,
  ChatEventMessage,
  Folder,
  Health,
  PluginChange,
  InstalledList,
  Usage,
  PluginAddition,
  Project,
  ProjectDraft,
  SectionDraft,
  ScheduledTask,
  ScheduleDraft,
  Account,
  ImportableSession,
  ImportProgress,
  ImportReport,
  UndoPreview,
} from "../../src/shared/ipc";
import type { Section } from "../../src/shared/sections";

export const FOLDER: Folder = {
  folderId: "11111111-1111-4111-8111-111111111111",
  name: "my-project",
  path: "C:\\dev\\my-project",
  trusted: false,
};
export const CHAT_ID = "22222222-2222-4222-8222-222222222222";

/** The preload api in memory. Results can be changed per test; calls are recorded. */
export class FakeApi implements Api {
  readonly calls: string[] = [];
  healthResult: Result<Health> = ok({
    path: "C:\\tools\\claude.exe",
    version: "2.1.355",
    isOutdated: false,
  });
  picked: Folder | null = FOLDER;
  recent: Folder[] = [];
  createResult: Result<{ chatId: string }> = ok({ chatId: CHAT_ID });
  sendResult: Result<void> = ok(undefined);
  private listener: (message: ChatEventMessage) => void = () => undefined;

  private record<T>(call: string, value: T): Promise<T> {
    this.calls.push(call);
    return Promise.resolve(value);
  }

  preferenceValues: Preferences = DEFAULT_PREFERENCES;
  readonly preferences = {
    get: () =>
      this.record(
        "preferences.get",
        ok({ ...this.preferenceValues, appVersion: "0.0.0" }),
      ),
    set: (change: Partial<Preferences>) =>
      this.record(`preferences.set ${JSON.stringify(change)}`, ok(undefined)),
  };
  usageValue: Usage = {
    plan: "pro",
    asOf: "2026-12-23T10:00:00.000Z",
    limits: [
      { kind: "session", scope: null, percent: 18, resetsAt: null },
      { kind: "weekly", scope: null, percent: 96, resetsAt: null },
    ],
  };
  usageFailure: Result<never> | undefined;
  accountValue: Account = {
    isSignedIn: true,
    email: "tester@example.test",
    organization: "Sample org",
    organizationId: "org-1",
    plan: "pro",
  };
  exportResult = { isSaved: true };
  readonly data = {
    export: () => this.record("data.export", ok(this.exportResult)),
    size: () => this.record("data.size", ok(3_145_728)),
  };
  readonly account = {
    get: () => this.record("account.get", ok(this.accountValue)),
  };
  readonly usage = {
    get: (isFresh: boolean) =>
      this.record(
        `usage.get ${String(isFresh)}`,
        this.usageFailure ?? ok(this.usageValue),
      ),
  };
  readonly health = {
    check: () => this.record("health.check", this.healthResult),
  };
  readonly folders = {
    pick: () => this.record("folders.pick", ok(this.picked)),
    listRecent: () => this.record("folders.listRecent", ok(this.recent)),
    list: () => this.record("folders.list", ok(this.recent)),
    remove: (id: string) => {
      this.recent = this.recent.filter((folder) => folder.folderId !== id);
      return this.record(`folders.remove ${id}`, ok(undefined));
    },
    trust: (id: string) =>
      this.record(
        `folders.trust ${id}`,
        this.picked
          ? ok({ ...this.picked, trusted: true })
          : err("NOT_FOUND", "gone"),
      ),
  };
  saved: ChatSummary[] = [];
  readonly sentTo: string[] = [];
  readonly attached: string[] = [];
  /** What the next add or pick gives. */
  attachment: Result<Attachment> = ok({
    attachmentId: "33333333-3333-4333-8333-333333333333",
    name: "notes.txt",
    kind: "file",
    size: 2,
  });
  opened: OpenedChat = {
    title: "",
    folderId: null,
    events: [],
    status: "idle",
    mode: "auto",
    isReadOnly: false,
  };
  attachmentPreview: Result<AttachmentPreview> = ok({
    kind: "text",
    text: "<b>first line</b>",
    isCut: false,
  });
  openResult: Result<void> = ok(undefined);
  /** How many copies of the file one pick returns. */
  picks = 1;
  files: readonly string[] = [];
  readonly attachments = {
    open: (attachmentId: string) =>
      this.record(`attachments.open ${attachmentId}`, this.openResult),
    reveal: (attachmentId: string) =>
      this.record(`attachments.reveal ${attachmentId}`, ok(undefined)),
    pick: () =>
      this.record(
        "attachments.pick",
        ok(
          this.attachment.ok
            ? {
                added: new Array<Attachment>(this.picks).fill(
                  this.attachment.value,
                ),
                errors: [],
              }
            : { added: [], errors: [this.attachment.error] },
        ),
      ),
    addFile: (file: object) =>
      this.record(
        `attachments.addFile ${file instanceof File ? file.name : "?"}`,
        this.attachment,
      ),
    preview: (attachmentId: string, chatId?: string) =>
      this.record(
        `attachments.preview ${attachmentId}${chatId === undefined ? "" : " sent"}`,
        this.attachmentPreview,
      ),
    save: (attachmentId: string) =>
      this.record(`attachments.save ${attachmentId}`, ok(undefined)),
    remove: (attachmentId: string) =>
      this.record(`attachments.remove ${attachmentId}`, ok(undefined)),
  };
  pluginList: Result<InstalledList> = ok([
    {
      id: "sample@market",
      name: "sample",
      source: "market",
      version: "1.0.0",
      isEnabled: true,
      canChange: true,
    },
  ]);
  skillsStatus: SkillsStatus = {
    choice: "declined",
    hasGit: true,
    groups: [],
  };
  readonly skills: Api["skills"] = {
    status: (isFresh: boolean) =>
      this.record(`skills.status ${String(isFresh)}`, ok(this.skillsStatus)),
    setUp: () => this.record("skills.setUp", ok(this.skillsStatus)),
    decline: () => this.record("skills.decline", ok(this.skillsStatus)),
    add: (id: string) => this.record(`skills.add ${id}`, ok(this.skillsStatus)),
  };
  readonly plugins = {
    add: (addition: PluginAddition) =>
      this.record(`plugins.add ${JSON.stringify(addition)}`, ok(true)),
    list: (isFresh: boolean) =>
      this.record(`plugins.list ${String(isFresh)}`, this.pluginList),
    discover: (query: string, isFresh: boolean) =>
      this.record(
        `plugins.discover ${query} ${String(isFresh)}`,
        ok([
          {
            id: "other@market",
            name: "other",
            source: "market",
            description: "Another one",
            installs: 12,
          },
        ]),
      ),
    reported: (isFresh: boolean) =>
      this.record(
        `plugins.reported ${String(isFresh)}`,
        ok({
          connectors: [{ name: "docs", status: "needs-auth", canRemove: true }],
          skills: [{ name: "review", description: "Reviews a change" }],
        }),
      ),
    change: (change: PluginChange) =>
      this.record(
        `plugins.change ${change.action} ${change.id}`,
        ok(undefined),
      ),
  };
  tasks: ScheduledTask[] = [];
  readonly schedules = {
    list: () => this.record("schedules.list", ok(this.tasks)),
    save: (draft: ScheduleDraft) => {
      const { name, prompt, every, time, weekday, isOn, taskId } = draft;
      this.tasks = [
        {
          name,
          prompt,
          every,
          time,
          weekday,
          isOn,
          taskId: taskId ?? "66666666-6666-4666-8666-666666666666",
          folder: null,
          nextRunAt: "2030-01-01T09:00:00.000Z",
          lastRunAt: null,
          lastError: null,
        },
      ];
      return this.record(
        `schedules.save ${draft.name} ${draft.every} ${String(draft.isOn)}`,
        ok(undefined),
      );
    },
    delete: (id: string) => {
      this.tasks = [];
      return this.record(`schedules.delete ${id}`, ok(undefined));
    },
    run: (id: string) => this.record(`schedules.run ${id}`, ok(undefined)),
  };
  savedProjects: Project[] = [];
  readonly projects = {
    list: () => this.record("projects.list", ok(this.savedProjects)),
    save: (draft: ProjectDraft) => {
      const project: Project = {
        projectId: draft.projectId ?? "77777777-7777-4777-8777-777777777777",
        name: draft.name,
        instructions: draft.instructions,
        folder: null,
        updatedAt: new Date().toISOString(),
      };
      this.savedProjects = [project];
      return this.record(`projects.save ${draft.name}`, ok(project));
    },
    delete: (id: string) => {
      this.savedProjects = [];
      return this.record(`projects.delete ${id}`, ok(undefined));
    },
  };
  savedSections: Section[] = [];
  readonly sections = {
    list: () => this.record("sections.list", ok(this.savedSections)),
    save: ({ sectionId, name }: SectionDraft) => {
      const section = {
        sectionId: sectionId ?? "88888888-8888-4888-8888-888888888888",
        name,
      };
      this.savedSections = [
        ...this.savedSections.filter((s) => s.sectionId !== sectionId),
        section,
      ];
      return this.record(`sections.save ${name}`, ok(section));
    },
    move: (id: string, by: -1 | 1) =>
      this.record(`sections.move ${id} ${String(by)}`, ok(undefined)),
    delete: (id: string) => {
      this.savedSections = this.savedSections.filter((s) => s.sectionId !== id);
      return this.record(`sections.delete ${id}`, ok(undefined));
    },
  };
  importable: ImportableSession[] = [];
  importReport: ImportReport | undefined;
  chosenFolder: Folder | null = null;
  private progress: ((progress: ImportProgress) => void) | undefined;
  latest: Result<string | null> = ok(null);
  private downloaded: ((percent: number) => void) | undefined;
  readonly updates = {
    check: () => this.record("updates.check", this.latest),
    download: () => {
      this.downloaded?.(60);
      return this.record("updates.download", ok(undefined));
    },
    install: () => this.record("updates.install", ok(undefined)),
    onProgress: (listener: (percent: number) => void) => {
      this.downloaded = listener;
      return () => undefined;
    },
  };
  readonly sessions = {
    list: () => this.record("sessions.list", ok(this.importable)),
    import: (ids: readonly string[]) => {
      this.progress?.({ done: 1, total: ids.length });
      return this.record(
        `sessions.import ${ids.join(" ")}`,
        ok(this.importReport ?? { imported: ids.length, failed: [] }),
      );
    },
    cancel: () => this.record("sessions.cancel", ok(undefined)),
    onProgress: (listener: (progress: ImportProgress) => void) => {
      this.progress = listener;
      return () => undefined;
    },
  };
  readonly chats = {
    chooseFolder: (chatId: string) =>
      this.record(`chats.chooseFolder ${chatId}`, ok(this.chosenFolder)),
    setFolder: (chatId: string, folderId: string) =>
      this.record(`chats.setFolder ${chatId} ${folderId}`, ok(undefined)),
    list: () => this.record("chats.list", ok(this.saved)),
    search: (query: string) =>
      this.record(
        `chats.search ${query}`,
        ok(this.saved.filter((chat) => chat.title.includes(query))),
      ),
    open: (chatId: string) =>
      this.record(`chats.open ${chatId}`, ok(this.opened)),
    files: (_chatId: string, query: string) =>
      this.record(
        `chats.files ${query}`,
        ok(this.files.filter((path) => path.includes(query))),
      ),
    export: (chatId: string) =>
      this.record(`chats.export:${chatId}`, ok(undefined)),
    openWindow: (chatId: string) =>
      this.record(`chats.openWindow ${chatId}`, ok(undefined)),
    rename: (chatId: string, title: string) =>
      this.record(`chats.rename ${chatId} ${title}`, ok(undefined)),
    delete: (chatId: string) => {
      this.saved = this.saved.filter((chat) => chat.chatId !== chatId);
      return this.record(`chats.delete ${chatId}`, ok(undefined));
    },
    setProject: (chatId: string, projectId: string | null) =>
      this.record(
        `chats.setProject ${chatId} ${projectId ?? "none"}`,
        ok(undefined),
      ),
    setSection: (chatId: string, sectionId: string | null) => {
      this.saved = this.saved.map((chat) =>
        chat.chatId === chatId ? { ...chat, sectionId } : chat,
      );
      return this.record(
        `chats.setSection ${chatId} ${sectionId ?? "none"}`,
        ok(undefined),
      );
    },
    setFlag: (chatId: string, flag: ChatFlag, value: boolean) => {
      this.saved = this.saved.map((chat) =>
        chat.chatId === chatId ? { ...chat, [flag]: value } : chat,
      );
      return this.record(
        `chats.setFlag ${chatId} ${flag} ${String(value)}`,
        ok(undefined),
      );
    },
    create: (
      id: string | null,
      projectId: string | null = null,
      isIncognito = false,
      heldChatId: string | null = null,
    ) =>
      this.record(
        `chats.create ${String(id)}${projectId === null ? "" : ` ${projectId}`}${isIncognito ? " incognito" : ""}${heldChatId === null ? "" : " held"}`,
        this.createResult,
      ),
    send: (chatId: string, text: string, ids: readonly string[] = []) => {
      this.attached.push(...ids);
      this.sentTo.push(chatId);
      // As main does: a chat is in the history from its first message.
      if (this.sendResult.ok && !this.saved.some((c) => c.chatId === chatId)) {
        const updatedAt = new Date().toISOString();
        this.saved.push({
          chatId,
          title: text,
          updatedAt,
          isPinned: false,
          isArchived: false,
          isUnread: false,
          sectionId: null,
          isScheduled: false,
          createdAt: "2026-01-01T00:00:00.000Z",
          projectId: null,
        });
      }
      return this.record(`chats.send ${text}`, this.sendResult);
    },
    stop: () => this.record("chats.stop", ok(undefined)),
    onEvent: (listener: (message: ChatEventMessage) => void) => {
      this.listener = listener;
      return () => undefined;
    },
  };
  copyResult: Result<void> = ok(undefined);
  currentContent: string | null = null;
  editorResult: Result<void> = ok(undefined);
  stepRead: Result<{ content: string }> = ok({ content: "one\ntwo" });
  undoPreview: Result<UndoPreview> = ok({ files: ["a.ts"], blocked: [] });
  readonly undo = {
    preview: (_chatId: string, checkpoint: string) =>
      this.record(`undo.preview ${checkpoint}`, this.undoPreview),
    run: (_chatId: string, checkpoint: string) =>
      this.record(`undo.run ${checkpoint}`, ok(undefined)),
  };
  readonly steps = {
    openInEditor: (_chatId: string, toolUseId: string) =>
      this.record(`steps.openInEditor ${toolUseId}`, this.editorResult),
    read: (_chatId: string, toolUseId: string) =>
      this.record(`steps.read ${toolUseId}`, this.stepRead),
  };
  readonly approvals = {
    currentFile: (_chatId: string, requestId: string) =>
      this.record(
        `approvals.currentFile ${requestId}`,
        ok({ content: this.currentContent }),
      ),
    answer: (_chatId: string, requestId: string, decision: ApprovalDecision) =>
      this.record(
        [
          "approvals.answer",
          requestId,
          decision.behavior,
          ...("reason" in decision ? [decision.reason] : []),
          ...("answers" in decision ? [JSON.stringify(decision.answers)] : []),
        ].join(" "),
        ok(undefined),
      ),
  };
  currentMode: PermissionMode = "auto";
  readonly mode = {
    get: () => this.record("mode.get", ok(this.currentMode)),
    set: (mode: PermissionMode) =>
      this.record(`mode.set ${mode}`, ok(undefined)),
  };
  currentModel: ModelChoice = "default";
  readonly model = {
    get: () => this.record("model.get", ok(this.currentModel)),
    list: () => this.record("model.list", ok(this.currentCatalog)),
    set: (model: ModelChoice, chatId: string | null) =>
      this.record(`model.set ${model} ${chatId ?? "none"}`, ok(undefined)),
  };
  currentEffort: EffortChoice = "default";
  currentCatalog: Catalog = { models: [] };
  /** The shown chat's own connectors; switching changes them. */
  ofChat = [
    { name: "files", status: "connected", canRemove: true },
    { name: "notes", status: "disabled", canRemove: true },
  ];
  readonly connectors = {
    list: () => this.record("connectors.list", ok(this.ofChat)),
    switch: (_chatId: string, name: string, isOn: boolean) => {
      this.ofChat = this.ofChat.map((each) =>
        each.name === name
          ? { ...each, status: isOn ? "connected" : "disabled" }
          : each,
      );
      const call = `connectors.switch ${name} ${String(isOn)}`;
      return this.record(call, ok(undefined));
    },
  };
  readonly effort = {
    get: () => this.record("effort.get", ok(this.currentEffort)),
    set: (effort: EffortChoice, chatId: string | null) =>
      this.record(`effort.set ${effort} ${chatId ?? "none"}`, ok(undefined)),
  };
  readonly theme = {
    get: () => this.record("theme.get", ok<"system">("system")),
    set: (theme: string) => this.record(`theme.set ${theme}`, ok(undefined)),
  };
  readonly shell = {
    openDataFolder: () => this.record("shell.openDataFolder", ok(undefined)),
    showClaudeSettings: () =>
      this.record("shell.showClaudeSettings", ok(undefined)),
    copyText: (text: string) =>
      this.record(`shell.copyText ${text}`, this.copyResult),
    openExternal: (url: string) =>
      this.record(`shell.openExternal ${url}`, ok(undefined)),
  };

  emit(event: ChatEvent, chatId = CHAT_ID): void {
    this.listener({ chatId, event });
  }
}
