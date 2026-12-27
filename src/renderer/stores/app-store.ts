import type {
  ApprovalDecision,
  Attachment,
  Catalog,
  ChatEvent,
  EffortChoice,
  ModelChoice,
  PermissionMode,
  Theme,
} from "../../shared/chat";
import {
  DEFAULT_PREFERENCES,
  type Preferences,
} from "../../shared/preferences";
import type { Usage, Account, ImportProgress } from "../../shared/ipc";
import type { AppError, AppErrorCode, Result } from "../../shared/errors";
import type {
  Api,
  ChatFlag,
  ChatSummary,
  Folder,
  Health,
  Project,
  ProjectDraft,
  ScheduledTask,
  ScheduleDraft,
} from "../../shared/ipc";
import type { Section } from "../../shared/sections";
import { chatIdFromLink, chatLink } from "../../shared/chat-link";
import { addTo, queuedFor, without, type Queued, type Queues } from "./queue";
import { applyEvent, emptyChat, type ChatView } from "./apply-event";
import { createStore, type Store } from "./create-store";
import {
  atStart,
  forget,
  replace,
  step,
  visit,
  type Place,
  type Trail,
} from "./navigation";
import { appCommand } from "./app-commands";
import {
  INCOGNITO,
  moveTo,
  NEW_CHAT,
  noDrafts,
  putBack,
  shownText,
  write,
  type Drafts,
} from "./drafts";
import { readCatalog, writeCatalog, type Keep } from "./catalog-cache";
import { createPluginStore } from "./plugin-store";
import { createSkillsStore } from "./skills-store";
import {
  closeTab,
  fileTab,
  madeTab,
  openTab,
  OUTPUTS_TAB,
  type Panel,
  type PanelTab,
} from "./panel";

export type HealthState =
  | { readonly kind: "checking" }
  | { readonly kind: "failed"; readonly code: AppErrorCode }
  | ({ readonly kind: "ready" } & Health);

export interface AppState {
  readonly health: HealthState;
  readonly isWarningDismissed: boolean;
  readonly recent: readonly Folder[];
  /** A trusted folder, or null for none (F1). */
  readonly folder: Folder | null;
  readonly pendingTrust: Folder | null;
  /** The permission mode (F5); manual until the saved one is known. */
  readonly mode: PermissionMode;
  readonly folderError: AppErrorCode | null;
  readonly model: ModelChoice;
  readonly effort: EffortChoice;
  readonly catalog: Catalog;
  readonly chatId: string | null;
  readonly chat: ChatView;
  /** The saved chats, newest first (F8). */
  readonly chats: readonly ChatSummary[];
  /** Null while not searching. */
  readonly query: string | null;
  readonly found: readonly ChatSummary[] | null;
  /** Chats in a turn, shown or not. */
  readonly activity: Readonly<Record<string, Activity>>;
  /** The shown chat cannot be continued (F9). */
  readonly isReadOnly: boolean;
  /** The shown imported chat waits for a folder; where it was held (F34). */
  readonly wantedFolder: string | null;
  readonly isImportOpen: boolean;
  readonly isUpdateOpen: boolean;
  /** The shown, or next, chat is not kept (F31). */
  readonly isIncognito: boolean;
  /** This window is one chat's own, and shows nothing else (F29, S23). */
  readonly isChatWindow: boolean;
  /** Chosen for the next message (F7). */
  readonly attachments: readonly Attachment[];
  readonly attachError: AppErrorCode | null;
  readonly theme: Theme;
  readonly isSettingsOpen: boolean;
  /** Where the window is, and where it has been (F14). */
  readonly trail: Trail;
  readonly projects: readonly Project[];
  /** The user's own headings in the sidebar (F32). */
  readonly sections: readonly Section[];
  /** Messages waiting for a reply to end (F35). */
  readonly queues: Queues;
  readonly tasks: readonly ScheduledTask[];
  /** The project a new chat will belong to (F19). */
  readonly project: Project | null;
  readonly preferences: Preferences;
  /** The plan's limits, once asked for (F25). */
  readonly usage: Usage | null;
  readonly isReadingUsage: boolean;
  /** The plan limits as the last reply reported them, and each chat's context (F39). */
  readonly limits: Meter;
  readonly contexts: Readonly<Record<string, number>>;
  /** Who Claude Code is signed in as, once asked for (F28). */
  readonly account: Account | null;
  readonly appVersion: string;
  /** Something that is not the shown chat's turn went wrong. */
  readonly pageError: AppErrorCode | null;
  /** The file Claude made that is shown beside its chat (F41). */
  readonly panel: Panel | null;
  /** Where the opened chat works; the folder list holds only recent ones. */
  readonly chatPlace: {
    readonly chatId: string;
    readonly path: string;
  } | null;
  readonly drafts: Drafts;
  /** Files matching what follows "@" in the box (F45). */
  readonly mentions: readonly string[];
  /** Counts messages put into the box to be changed, which moves the keys there (F18). */
  readonly edits: number;
}

const initial: AppState = {
  health: { kind: "checking" },
  isWarningDismissed: false,
  recent: [],
  folder: null,
  pendingTrust: null,
  mode: "manual",
  folderError: null,
  model: "default",
  effort: "default",
  catalog: { models: [] },
  chatId: null,
  chat: emptyChat,
  chats: [],
  query: null,
  found: null,
  activity: {},
  wantedFolder: null,
  isImportOpen: false,
  isUpdateOpen: false,
  isReadOnly: false,
  isIncognito: false,
  isChatWindow: false,
  attachments: [],
  attachError: null,
  theme: "system",
  isSettingsOpen: false,
  trail: atStart,
  projects: [],
  sections: [],
  queues: {},
  tasks: [],
  project: null,
  panel: null,
  chatPlace: null,
  drafts: noDrafts,
  mentions: [],
  edits: 0,
  pageError: null,
  preferences: DEFAULT_PREFERENCES,
  usage: null,
  isReadingUsage: false,
  limits: {},
  contexts: {},
  account: null,
  appVersion: "",
};

type Meter = Pick<Extract<ChatEvent, { kind: "meter" }>, "fiveHour" | "week">;

export type Activity = "busy" | "waiting";

/** The sidebar's mark for a chat after this event; undefined for none. */
function activityAfter(
  old: Activity | undefined,
  event: ChatEvent,
): Activity | undefined {
  if (event.kind === "turn_end") return undefined;
  if (event.kind !== "status") return old;
  if (event.status === "idle") return undefined;
  return event.status === "waiting_approval" ? "waiting" : "busy";
}

/** S31: main refuses more when the message is sent. */
const MAX_PER_MESSAGE = 10;

/** Runs `flush` once per screen frame. */
export type Schedule = (flush: () => void) => void;

export function createAppStore(api: Api, schedule: Schedule, keep?: Keep) {
  /** The files waiting in the boxes not on show, by the box's key. */
  const boxFiles = new Map<string, readonly Attachment[]>();
  /** Deleted and left incognito chats: nothing is put back for them. */
  const gone = new Set<string>();
  const store: Store<AppState> = createStore(initial);
  const { getState, setState } = store;
  const kept = keep === undefined ? undefined : readCatalog(keep);
  if (kept !== undefined) setState({ catalog: kept });
  const plugins = createPluginStore(api);
  const skills = createSkillsStore(api);
  let waiting: ChatEvent[] = [];
  /** By chat: the cards that wait for an answer, also of chats not on show. */
  const cards = new Map<string, Set<string>>();
  /** True when this card is the first to wait in its chat. */
  function noteCard(chatId: string, event: ChatEvent): boolean {
    const open = cards.get(chatId) ?? new Set<string>();
    if (event.kind === "approval_request") {
      cards.set(chatId, open.add(event.requestId));
      return open.size === 1;
    }
    if (event.kind === "approval_answer") open.delete(event.requestId);
    const isOver =
      event.kind === "turn_end" ||
      (event.kind === "status" && event.status === "idle");
    if (isOver || open.size === 0) cards.delete(chatId);
    return false;
  }
  /** Set aside for a card, and the window so narrow that this hides it. */
  const isHidden = (panel: Panel) =>
    panel.isSetAside === true &&
    cards.has(panel.chatId) &&
    window.matchMedia("(max-width: 900px)").matches;
  /** Numbers the queued messages. */
  let queued = 0;
  /** The chat created ahead of the first message, so Claude Code is already starting. */
  let ahead:
    { key: string; created: ReturnType<Api["chats"]["create"]> } | undefined;

  /** What a new chat would be started with. */
  const target = () => {
    const { folder, project } = getState();
    const folderId = folder?.folderId ?? null;
    const projectId = project?.projectId ?? null;
    const { isIncognito } = getState();
    return {
      folderId,
      projectId,
      isIncognito,
      key: `${String(folderId)} ${String(projectId)} ${String(isIncognito)}`,
    };
  };

  /** Counts changes of the shown chat, so a slow answer cannot replace a later one. */
  let view = 0;
  /** The incognito chat that has a message, to discard when it is left. */
  let incognitoId: string | undefined;

  async function loadChats(): Promise<void> {
    const [listed, sections] = await Promise.all([
      api.chats.list(),
      api.sections.list(),
    ]);
    setState({
      ...(listed.ok ? { chats: listed.value } : {}),
      ...(sections.ok ? { sections: sections.value } : {}),
    });
    const { query } = getState();
    if (query !== null) await search(query);
  }

  async function search(query: string | null): Promise<void> {
    if (getState().isChatWindow) return;
    setState({
      query,
      ...(query === null || query === "" ? { found: null } : {}),
    });
    if (query === null || query === "") return;
    // A pasted chat link names its chat; there is nothing to search for.
    const linked = chatIdFromLink(query);
    if (linked !== undefined) {
      setState({
        found: getState().chats.filter((chat) => chat.chatId === linked),
      });
      return;
    }
    const found = await api.chats.search(query);
    // A later keystroke has its own answer on the way.
    if (found.ok && getState().query === query) {
      setState({ found: found.value });
    }
  }

  function mark(chatId: string, event: ChatEvent): void {
    const { activity } = getState();
    const next = activityAfter(activity[chatId], event);
    if (next === activity[chatId]) return;
    const rest = Object.fromEntries(
      Object.entries(activity).filter(([id]) => id !== chatId),
    );
    setState({
      activity: next === undefined ? rest : { ...rest, [chatId]: next },
    });
  }

  function prepare(): void {
    // Another folder may be asked about now: what was listed is not offered for it.
    asked += 1;
    setState({ mentions: [] });
    const { folderId, projectId, isIncognito, key } = target();
    const held = ahead?.key === key ? ahead.created : undefined;
    const created = create();
    async function create() {
      const last = await held;
      const heldId = last?.ok === true ? last.value.chatId : null;
      return api.chats.create(folderId, projectId, isIncognito, heldId);
    }
    ahead = { key, created };
    void created.then(loadCatalog);
  }

  /** Ready before "New" is pressed. Only for what "New" would start. */
  function prepareNext(): void {
    const { isChatWindow, isIncognito, project } = getState();
    if (isChatWindow || isIncognito || project !== null) return;
    if (ahead === undefined) prepare();
  }

  /** The shown chat, or the one made ahead for the new-chat screen. */
  async function shownChatId(): Promise<string | null> {
    const { chatId } = getState();
    if (chatId !== null) return chatId;
    const { key } = target();
    const made = await (ahead?.key === key ? ahead.created : undefined);
    return made?.ok === true ? made.value.chatId : null;
  }

  /** Only the newest question's answer is shown; none for a chat left meanwhile. */
  let asked = 0;
  async function suggestFiles(query: string): Promise<void> {
    const at = view;
    const mine = ++asked;
    const chatId = await shownChatId();
    if (chatId === null) return;
    const listed = await api.chats.files(chatId, query);
    if (at !== view || mine !== asked) return;
    setState({ mentions: listed.ok ? listed.value : [] });
  }

  /** Model versions come from the started process, so they arrive a little later. */
  async function loadCatalog(): Promise<void> {
    const listed = await api.model.list();
    if (!listed.ok) return;
    // Before the process has answered, the list is empty: keep the last one.
    if (listed.value.models.length === 0) return;
    setState({ catalog: listed.value });
    if (keep !== undefined) writeCatalog(keep, listed.value);
  }

  /** The prepared chat for this folder, or a new one when there is none that worked. */
  async function takeChat() {
    const { folderId, projectId, isIncognito, key } = target();
    const prepared = ahead?.key === key ? ahead.created : undefined;
    ahead = undefined;
    const result = await prepared;
    return result?.ok === true
      ? result
      : api.chats.create(folderId, projectId, isIncognito);
  }

  function apply(events: readonly ChatEvent[]): void {
    for (const event of events) {
      if (event.kind === "mode_changed") setState({ mode: event.mode });
      if (event.kind === "notice" && event.code === "SESSION_LOST") {
        setState({ isReadOnly: true });
      }
    }
    setState({ chat: events.reduce(applyEvent, getState().chat) });
  }

  function flush(): void {
    const events = waiting;
    waiting = [];
    if (events.length > 0) apply(events);
  }

  function meter(chatId: string, event: Extract<ChatEvent, { kind: "meter" }>) {
    const { context, fiveHour, week } = event;
    const { limits, contexts } = getState();
    setState({
      limits: {
        ...limits,
        ...(fiveHour === undefined ? {} : { fiveHour }),
        ...(week === undefined ? {} : { week }),
      },
      ...(context === undefined
        ? {}
        : { contexts: { ...contexts, [chatId]: context } }),
    });
  }

  api.chats.onEvent(({ chatId, event }) => {
    if (event.kind === "meter") {
      meter(chatId, event);
      return;
    }
    mark(chatId, event);
    // A chat this window did not start: a scheduled one (F21).
    const isNewHere = !getState().chats.some((chat) => chat.chatId === chatId);
    if (event.kind === "user_message" && isNewHere) {
      void loadChats();
      // Its task has a new next time.
      void loadSchedules();
    }
    // The order in the list is by last message.
    if (event.kind === "turn_end") {
      if (event.outcome !== "done") takeBack(chatId);
      else if (queuedFor(getState().queues, chatId).length > 0) {
        void sendQueued(chatId);
      } else if (chatId === getState().chatId) prepareNext();
      // A reply you were not looking at is marked until the chat is opened.
      if (chatId === getState().chatId) void loadChats();
      else if (getState().chats.some((chat) => chat.chatId === chatId)) {
        void setFlag([chatId], "isUnread", true);
      }
    }
    // A card that waits for an answer is not left behind the panel, also in a chat that
    // is not on show just now. Opening a tab brings the panel back, and a further card
    // leaves it: hiding it again would put a live card under the pointer (S26).
    const { panel } = getState();
    if (noteCard(chatId, event) && panel?.chatId === chatId) {
      setState({ panel: { ...panel, isWide: false, isSetAside: true } });
    }
    if (chatId !== getState().chatId) return;
    // The newest file shows itself (F41); one that cannot be previewed stays a card.
    if (event.kind === "made_files") {
      const item = event.files.find((each) => each.isPreviewable === true);
      if (item !== undefined) {
        setState({ panel: openTab(getState().panel, chatId, madeTab(item)) });
      }
    }
    // Deltas are batched per frame; anything else applies them first, in order.
    waiting.push(event);
    if (event.kind !== "assistant_text_delta") flush();
    else if (waiting.length === 1) schedule(flush);
  });

  function showTab(tab: PanelTab): void {
    const { chatId, panel } = getState();
    if (chatId !== null) setState({ panel: openTab(panel, chatId, tab) });
  }

  function fail(error: AppError): void {
    apply([
      { kind: "notice", text: error.message, code: error.code },
      { kind: "status", status: "idle" },
    ]);
  }

  /** The kept figures show at once; newer ones replace them. */
  async function loadUsage(): Promise<void> {
    if (getState().isReadingUsage) return;
    setState({ isReadingUsage: true });
    for (const isFresh of [false, true]) {
      const got = await api.usage.get(isFresh);
      if (got.ok) setState({ usage: got.value });
      else setState({ pageError: got.error.code });
    }
    setState({ isReadingUsage: false });
  }

  /** A failure leaves the page without the details, which says so itself. */
  async function loadAccount(): Promise<void> {
    const got = await api.account.get();
    if (got.ok) setState({ account: got.value });
  }

  async function loadPreferences(): Promise<void> {
    const got = await api.preferences.get();
    if (!got.ok) return;
    const { appVersion, ...preferences } = got.value;
    setState({ preferences, appVersion });
  }

  /** Shown at once, as it is typed; saved behind. */
  async function setPreferences(change: Partial<Preferences>): Promise<void> {
    setState({ preferences: { ...getState().preferences, ...change } });
    const saved = await api.preferences.set(change);
    if (!saved.ok) report(saved.error);
    // Chosen outside Settings; the process started ahead has the old one.
    else if (change.replyLanguage !== undefined) prepare();
    else if (change.archiveAfter !== undefined) await loadChats();
  }

  /** Instructions as they were when Settings opened. */
  let instructionsAtOpen = "";
  const instructionsNow = () => {
    const { instructions, name, work } = getState().preferences;
    return JSON.stringify([instructions, name, work]);
  };
  function showSettings(isSettingsOpen: boolean): void {
    setState({ isSettingsOpen });
    if (isSettingsOpen) instructionsAtOpen = instructionsNow();
    // The process started ahead has the old ones.
    else if (instructionsNow() !== instructionsAtOpen) prepare();
  }

  /** For anything but the shown chat's turn, which keeps its state. */
  function report(error: AppError): void {
    setState({ pageError: error.code });
  }

  /** `linked` is the chat this window was opened for (F29). */
  async function start(linked?: string): Promise<void> {
    if (linked !== undefined) setState({ isChatWindow: true });
    setState({ health: { kind: "checking" } });
    const health = await api.health.check();
    if (!health.ok) {
      setState({ health: { kind: "failed", code: health.error.code } });
      return;
    }
    const mode = await api.mode.get();
    if (mode.ok) setState({ mode: mode.value });
    const model = await api.model.get();
    if (model.ok) setState({ model: model.value });
    const effort = await api.effort.get();
    if (effort.ok) setState({ effort: effort.value });
    const theme = await api.theme.get();
    if (theme.ok) setState({ theme: theme.value });
    await loadPreferences();
    // Only now is the screen shown: a setting changed before would be overwritten.
    setState({ health: { kind: "ready", ...health.value } });
    // A chat's own window starts no chat ahead.
    if (linked === undefined) prepare();
    await loadChats();
    await loadProjects();
    await loadRecent();
    if (linked !== undefined) await openChat(linked);
  }

  async function linkChat(
    chatId: string,
    action: "copyLink" | "openWindow" | "export",
  ): Promise<void> {
    const run = {
      copyLink: () => api.shell.copyText(chatLink(chatId)),
      openWindow: () => api.chats.openWindow(chatId),
      export: () => api.chats.export(chatId),
    };
    const done = await run[action]();
    if (!done.ok) report(done.error);
  }

  /** Every folder the app knows, for Settings (F11). */
  async function knownFolders() {
    const listed = await api.folders.list();
    return listed.ok ? listed.value : [];
  }

  /** Known, not trusted: that is asked when a chat first uses it (S29). */
  async function addKnownFolder(): Promise<void> {
    const picked = await api.folders.pick();
    if (!picked.ok) report(picked.error);
    await loadRecent();
  }

  async function removeKnownFolder(folderId: string): Promise<void> {
    const removed = await api.folders.remove(folderId);
    if (!removed.ok) report(removed.error);
    // Its trust went with it, so no chat can start there.
    else if (getState().folder?.folderId === folderId) selectFolder(null);
    await loadRecent();
  }

  async function showClaudeSettings(): Promise<void> {
    const shown = await api.shell.showClaudeSettings();
    if (!shown.ok) report(shown.error);
  }

  /** Another window may have changed the mode before the first message (F5). */
  async function refreshMode(): Promise<void> {
    if (getState().chatId !== null) return;
    const mode = await api.mode.get();
    if (mode.ok) setState({ mode: mode.value });
  }

  async function loadRecent(): Promise<void> {
    const recent = await api.folders.listRecent();
    if (recent.ok) setState({ recent: recent.value });
    else setState({ folderError: recent.error.code });
  }

  function selectFolder(folder: Folder | null): void {
    setState(
      folder === null || folder.trusted
        ? { folder, pendingTrust: null, folderError: null }
        : { pendingTrust: folder, folderError: null },
    );
    if (folder === null || folder.trusted) prepare();
  }

  function hold(added: Attachment): void {
    const { attachments } = getState();
    if (attachments.length >= MAX_PER_MESSAGE) {
      void api.attachments.remove(added.attachmentId);
      setState({ attachError: "ATTACHMENT_LIMIT" });
      return;
    }
    setState({ attachments: [...attachments, added] });
  }

  /** Files put back in a box, shown or waiting, ahead of any chosen since. */
  function putFiles(key: string, files: readonly Attachment[]): void {
    if (files.length === 0) return;
    const { drafts, attachments } = getState();
    if (drafts.at === key) {
      setState({ attachments: [...files, ...attachments] });
    } else boxFiles.set(key, [...files, ...(boxFiles.get(key) ?? [])]);
  }

  async function pickAttachments(): Promise<void> {
    const at = view;
    const picked = await api.attachments.pick();
    if (!picked.ok) {
      setState({ attachError: picked.error.code });
      return;
    }
    // Chosen for a chat that is no longer shown.
    if (at !== view) {
      for (const each of picked.value.added) {
        void api.attachments.remove(each.attachmentId);
      }
      return;
    }
    setState({ attachError: picked.value.errors[0]?.code ?? null });
    picked.value.added.forEach(hold);
  }

  async function addFiles(files: readonly File[]): Promise<void> {
    const at = view;
    setState({ attachError: null });
    for (const file of files) {
      const added = await api.attachments.addFile(file);
      if (at !== view) {
        if (added.ok) {
          void api.attachments.remove(added.value.attachmentId);
        }
        return;
      }
      if (added.ok) hold(added.value);
      else setState({ attachError: added.error.code });
    }
  }

  function removeAttachment(attachmentId: string): void {
    setState({
      attachments: getState().attachments.filter(
        (item) => item.attachmentId !== attachmentId,
      ),
      attachError: null,
    });
    void api.attachments.remove(attachmentId);
  }

  /**
   * Before another box is shown: each keeps the files chosen for it, like its text. An
   * incognito one keeps nothing once it is left (F31).
   */
  function changeFiles(to: string): void {
    const { drafts, attachments } = getState();
    setState({ attachError: null, mentions: [] });
    if (drafts.at === to) return;
    if (drafts.at === INCOGNITO) discard(attachments);
    else if (attachments.length > 0) boxFiles.set(drafts.at, attachments);
    setState({ attachments: boxFiles.get(to) ?? [] });
    boxFiles.delete(to);
  }

  /** True when the app has done what the command says. */
  function runCommand(text: string): boolean {
    const { catalog, chatId, attachments } = getState();
    if (attachments.length > 0) return false;
    const command = appCommand(text, catalog.models);
    switch (command?.kind) {
      case undefined:
        return false;
      case "new":
        void newChat();
        return true;
      case "settings":
        showSettings(true);
        return true;
      case "plugins":
        visitPlace({ page: "plugins" });
        plugins.load();
        return true;
      case "focus": {
        const isOn =
          command.isOn ?? getState().preferences.transcriptView === "normal";
        void setPreferences({ transcriptView: isOn ? "focus" : "normal" });
        return true;
      }
      case "model":
        void setModel(command.model);
        return true;
      case "effort":
        void setEffort(command.effort);
        return true;
      case "rename":
        if (chatId === null) return false;
        void renameChat(chatId, command.title);
        return true;
    }
  }

  function setDraft(text: string): void {
    const { drafts } = getState();
    setState({ drafts: write(drafts, drafts.at, text) });
  }

  /** Sends what is in the box, which is empty at once. */
  async function sendDraft(): Promise<void> {
    const { chat, chatId, drafts, attachments } = getState();
    // A box given files back can hold more than one message takes (S31).
    if (attachments.length > MAX_PER_MESSAGE) {
      setState({ attachError: "ATTACHMENT_LIMIT" });
      return;
    }
    if (chat.status !== "idle") {
      const text = shownText(drafts);
      // Its chat is still being made: the text stays in the box.
      if (chatId === null) return;
      if (text.trim() === "" && attachments.length === 0) return;
      setDraft("");
      if (runCommand(text)) return;
      const item = { id: ++queued, text, attachments };
      setState({
        queues: addTo(getState().queues, chatId, item),
        attachments: [],
        attachError: null,
      });
      return;
    }
    setDraft("");
    await send(shownText(drafts), drafts.at);
  }

  /** The next message of a chat, shown or not, once its reply has ended (F35). */
  async function sendQueued(chatId: string): Promise<void> {
    const [next] = queuedFor(getState().queues, chatId);
    if (next === undefined) return;
    setState({ queues: without(getState().queues, chatId, next.id) });
    const ids = next.attachments.map((item) => item.attachmentId);
    const sent = await api.chats.send(chatId, next.text, ids);
    if (sent.ok) return;
    putInBox(chatId, [next]);
    takeBack(chatId);
    report(sent.error);
  }

  /** After a stop or a failure nothing is sent by itself: the user decides. */
  function takeBack(chatId: string): void {
    const items = queuedFor(getState().queues, chatId);
    if (items.length === 0) return;
    setState({ queues: { ...getState().queues, [chatId]: [] } });
    putInBox(chatId, items);
  }

  /** The key of a chat's box: an incognito one shows under its own name. */
  const boxOf = (chatId: string) =>
    chatId === incognitoId ? INCOGNITO : chatId;

  /** Nothing waiting for a chat that no longer exists stays (F31). */
  function forgetChat(chatId: string): void {
    gone.add(chatId);
    const { queues } = getState();
    discard(boxFiles.get(chatId) ?? []);
    boxFiles.delete(chatId);
    discard(queuedFor(queues, chatId).flatMap((item) => item.attachments));
    setState({ queues: { ...queues, [chatId]: [] } });
    // Its tabs name files it worked on.
    if (getState().panel?.chatId === chatId) setState({ panel: null });
  }

  function putInBox(chatId: string, items: readonly Queued[]): void {
    if (gone.has(chatId)) {
      discard(items.flatMap((item) => item.attachments));
      return;
    }
    const key = boxOf(chatId);
    const { drafts } = getState();
    const text = items.map((item) => item.text).filter((each) => each !== "");
    if (text.length > 0) {
      setState({ drafts: putBack(drafts, key, text.join("\n")) });
    }
    putFiles(
      key,
      items.flatMap((item) => item.attachments),
    );
  }

  function discard(files: readonly Attachment[]): void {
    for (const each of files) void api.attachments.remove(each.attachmentId);
  }

  function unqueue(id: number, isEdited: boolean): void {
    const { chatId, queues } = getState();
    const item = queuedFor(queues, chatId).find((each) => each.id === id);
    if (chatId === null || item === undefined) return;
    setState({ queues: without(queues, chatId, id) });
    if (isEdited) {
      putInBox(chatId, [item]);
      setState({ edits: getState().edits + 1 });
    } else discard(item.attachments);
  }

  /** `from` is the draft the text was taken from, to put it back if it is not sent. */
  async function send(text: string, from?: string): Promise<void> {
    const { chat } = getState();
    if (chat.status !== "idle" || runCommand(text)) return;
    // Before the first await, so a second Enter cannot send twice.
    apply([{ kind: "status", status: "starting" }]);
    const { attachments } = getState();
    // Gone from the composer at once; back if the message is not taken.
    setState({ attachments: [], attachError: null });
    const at = view;
    // Read once: a later choice is about the next chat, not this message.
    const { isIncognito } = getState();
    const failed = (error: AppError) => {
      const { drafts } = getState();
      // Once left, a chat made for this message cannot be found again, so the text
      // goes to the new-chat screen; an incognito one goes with its chat.
      if (from !== undefined && (at === view || !isIncognito)) {
        const key = at === view ? drafts.at : from;
        setState({ drafts: putBack(drafts, key, text) });
      }
      if (at === view) {
        setState({
          attachments: [...attachments, ...getState().attachments],
        });
        fail(error);
        const shown = getState().chatId;
        if (error.code === "CHAT_CHANGED" && shown !== null) void reread(shown);
        return;
      }
      // With its text, back to the box it was sent from.
      if (from !== undefined && !isIncognito) putFiles(from, attachments);
      else discard(attachments);
      report(error);
    };
    let { chatId } = getState();
    if (chatId === null) {
      const created = await takeChat();
      if (!created.ok) {
        failed(created.error);
        return;
      }
      chatId = created.value.chatId;
      // Left while it was being made: an incognito message is not sent at all.
      if (isIncognito && at !== view) {
        discard(attachments);
        const removed = await api.chats.delete(chatId);
        if (!removed.ok) report(removed.error);
        return;
      }
      if (isIncognito) incognitoId = chatId;
      if (at === view) {
        // Not on the way back: an incognito chat is gone once it is left.
        const trail = isIncognito
          ? getState().trail
          : replace(getState().trail, { page: "chat", chatId });
        const { drafts } = getState();
        setState({
          chatId,
          trail,
          drafts: isIncognito ? drafts : moveTo(drafts, chatId),
        });
      }
    }
    const ids = attachments.map((item) => item.attachmentId);
    const sent = await api.chats.send(chatId, text, ids);
    if (!sent.ok) failed(sent.error);
    else await loadChats();
  }

  async function setMode(mode: PermissionMode): Promise<void> {
    const saved = await api.mode.set(mode);
    if (saved.ok) setState({ mode });
    else report(saved.error);
  }

  async function setModel(model: ModelChoice): Promise<void> {
    const saved = await api.model.set(model, getState().chatId);
    if (saved.ok) setState({ model });
    else report(saved.error);
  }

  async function setTheme(theme: Theme): Promise<void> {
    const saved = await api.theme.set(theme);
    if (saved.ok) setState({ theme });
    else report(saved.error);
  }

  /** Looks for Claude Code again without leaving the screen. */
  async function redetect(): Promise<void> {
    const health = await api.health.check();
    setState({
      health: health.ok
        ? { kind: "ready", ...health.value }
        : { kind: "failed", code: health.error.code },
    });
  }

  async function setEffort(effort: EffortChoice): Promise<void> {
    const saved = await api.effort.set(effort, getState().chatId);
    if (saved.ok) setState({ effort });
    else report(saved.error);
  }

  async function answer(
    requestId: string,
    decision: ApprovalDecision,
  ): Promise<void> {
    const { chatId } = getState();
    if (chatId === null) return;
    const answered = await api.approvals.answer(chatId, requestId, decision);
    if (!answered.ok) fail(answered.error);
  }

  /** What is in the file now; undefined when it cannot be shown. */
  async function currentFile(
    requestId: string,
  ): Promise<string | null | undefined> {
    const { chatId } = getState();
    if (chatId === null) return undefined;
    const read = await api.approvals.currentFile(chatId, requestId);
    return read.ok ? read.value.content : undefined;
  }

  async function stop(): Promise<void> {
    const { chatId, chat } = getState();
    if (chatId === null || chat.status === "idle") return;
    const stopped = await api.chats.stop(chatId);
    if (!stopped.ok) fail(stopped.error);
  }

  async function pickFolder(): Promise<void> {
    const picked = await api.folders.pick();
    if (!picked.ok) setState({ folderError: picked.error.code });
    else if (picked.value !== null) selectFolder(picked.value);
  }

  async function confirmTrust(): Promise<void> {
    const { pendingTrust } = getState();
    if (pendingTrust === null) return;
    const trusted = await api.folders.trust(pendingTrust.folderId);
    if (!trusted.ok) {
      setState({ pendingTrust: null, folderError: trusted.error.code });
      return;
    }
    selectFolder(trusted.value);
    await loadRecent();
  }

  /** A reply in another chat carries on; the sidebar marks it. */
  const visitPlace = (place: Place) => {
    if (getState().isChatWindow && place.page !== "chat") return;
    setState({ trail: visit(getState().trail, place), pageError: null });
  };

  async function newChat(): Promise<void> {
    if (getState().isChatWindow) return;
    visitPlace({ page: "chat", chatId: null });
    setState({ project: null });
    endIncognito();
    await showNewChat();
  }

  /** Turns the chat about to be started into one that is not kept, or back. */
  async function toggleIncognito(): Promise<void> {
    if (getState().isChatWindow) return;
    const { chatId, chat } = getState();
    // Not while the first message is on its way: its chat is already decided.
    if (chatId === null && chat.status !== "idle") return;
    if (chatId !== null) {
      if (getState().isIncognito) endIncognito();
      else setState({ isIncognito: true });
      await showNewChat();
      return;
    }
    const { isIncognito, drafts } = getState();
    const to = isIncognito ? NEW_CHAT : INCOGNITO;
    setState({
      isIncognito: !isIncognito,
      drafts: moveTo(drafts, to),
      // The box's own files travel with its text, beside any already there.
      attachments: [...getState().attachments, ...(boxFiles.get(to) ?? [])],
    });
    boxFiles.delete(to);
    prepare();
  }

  /** Its unsent text is not kept either (F31). */
  function endIncognito(): void {
    setState({
      isIncognito: false,
      drafts: write(getState().drafts, INCOGNITO, ""),
    });
  }

  function discardIncognito(): void {
    const chatId = incognitoId;
    incognitoId = undefined;
    if (chatId === undefined) return;
    forgetChat(chatId);
    // Nothing of an incognito chat stays, its context figure included (F31).
    const contexts = Object.fromEntries(
      Object.entries(getState().contexts).filter(([id]) => id !== chatId),
    );
    setState({ contexts });
    void api.chats.delete(chatId).then((done) => {
      if (!done.ok) report(done.error);
    });
  }

  async function loadSchedules(): Promise<void> {
    const listed = await api.schedules.list();
    if (listed.ok) setState({ tasks: listed.value });
  }

  /** Shows what went wrong, and what the tasks are now. */
  async function changeSchedules(change: Promise<Result<void>>) {
    const done = await change;
    if (!done.ok) report(done.error);
    await loadSchedules();
    return done.ok;
  }

  async function trustFolder(folderId: string): Promise<Folder | null> {
    const trusted = await api.folders.trust(folderId);
    await loadRecent();
    return trusted.ok ? trusted.value : null;
  }

  async function loadProjects(): Promise<void> {
    const listed = await api.projects.list();
    if (listed.ok) setState({ projects: listed.value });
  }

  async function newProjectChat(project: Project): Promise<void> {
    if (getState().isChatWindow) return;
    visitPlace({ page: "chat", chatId: null });
    // The folder first, so only one process is started ahead.
    const isReady = project.folder === null || project.folder.trusted;
    setState({
      project,
      folder: isReady ? project.folder : null,
      pendingTrust: isReady ? null : project.folder,
    });
    await showNewChat();
  }

  /** The saved project, or undefined with the reason on screen. */
  async function saveProject(
    draft: ProjectDraft,
  ): Promise<Project | undefined> {
    const saved = await api.projects.save(draft);
    await loadProjects();
    if (!saved.ok) {
      report(saved.error);
      return undefined;
    }
    return saved.value;
  }

  async function deleteProject(projectId: string): Promise<void> {
    const removed = await api.projects.delete(projectId);
    if (!removed.ok) report(removed.error);
    await loadProjects();
    visitPlace({ page: "projects" });
  }

  async function pickProjectFolder(): Promise<Folder | null> {
    const picked = await api.folders.pick();
    return picked.ok ? picked.value : null;
  }

  async function showNewChat(): Promise<void> {
    view += 1;
    // Leaving a sent incognito chat ends incognito; an unsent one keeps it.
    if (incognitoId !== undefined && getState().chatId !== null) {
      endIncognito();
    }
    discardIncognito();
    waiting = [];
    const { drafts, isIncognito } = getState();
    changeFiles(isIncognito ? INCOGNITO : NEW_CHAT);
    setState({
      chatId: null,
      chat: emptyChat,
      isReadOnly: false,
      wantedFolder: null,
      drafts: { ...drafts, at: isIncognito ? INCOGNITO : NEW_CHAT },
    });
    // A mode that only one chat moved to ends with it.
    const mode = await api.mode.get();
    if (mode.ok) setState({ mode: mode.value });
    prepare();
    await loadRecent();
  }

  async function openChat(chatId: string): Promise<void> {
    const { isChatWindow, chatId: shown } = getState();
    if (isChatWindow && shown !== null && shown !== chatId) return;
    visitPlace({ page: "chat", chatId });
    await showChat(chatId);
    if (getState().chats.find((chat) => chat.chatId === chatId)?.isUnread) {
      await setFlag([chatId], "isUnread", false);
    }
  }

  async function showChat(chatId: string): Promise<void> {
    if (chatId === getState().chatId) return;
    const at = ++view;
    discardIncognito();
    endIncognito();
    waiting = [];
    changeFiles(chatId);
    // Until the answer, events are left out: the answer holds them all.
    setState({ chatId: null, drafts: { ...getState().drafts, at: chatId } });
    const opened = await api.chats.open(chatId);
    if (at !== view) return;
    if (!opened.ok) {
      setState({ chat: emptyChat, isReadOnly: false, wantedFolder: null });
      fail(opened.error);
      return;
    }
    const { events, status, mode, folderId, isReadOnly } = opened.value;
    const { folderPath } = opened.value;
    setState({
      chatPlace: folderPath === undefined ? null : { chatId, path: folderPath },
    });
    setState({
      chatId,
      chat: { ...events.reduce(applyEvent, emptyChat), status },
      mode,
      isReadOnly,
      wantedFolder: opened.value.wantedFolder ?? null,
      folder:
        getState().recent.find((folder) => folder.folderId === folderId) ??
        null,
    });
    mark(chatId, { kind: "status", status });
  }

  /** The events again, when main has replaced what a chat holds (F34). */
  async function reread(chatId: string): Promise<void> {
    const at = view;
    const opened = await api.chats.open(chatId);
    if (at !== view || !opened.ok) return;
    const { events, status } = opened.value;
    setState({ chat: { ...events.reduce(applyEvent, emptyChat), status } });
  }

  async function chooseChatFolder(): Promise<Folder | null> {
    const { chatId } = getState();
    if (chatId === null) return null;
    const picked = await api.chats.chooseFolder(chatId);
    if (!picked.ok) report(picked.error);
    return picked.ok ? picked.value : null;
  }

  async function setChatFolder(folderId: string): Promise<void> {
    const { chatId } = getState();
    if (chatId === null) return;
    const done = await api.chats.setFolder(chatId, folderId);
    if (!done.ok) {
      report(done.error);
      return;
    }
    await loadRecent();
    // Opened again: now it may be continued.
    setState({ chatId: null });
    await showChat(chatId);
  }

  async function renameChat(chatId: string, title: string): Promise<void> {
    const renamed = await api.chats.rename(chatId, title);
    if (!renamed.ok) report(renamed.error);
    await loadChats();
  }

  /** Back and Forward: shows a place without adding it to the trail. */
  async function travel(by: -1 | 1): Promise<void> {
    const trail = step(getState().trail, by);
    const place = trail?.places[trail.at];
    if (trail === undefined || place === undefined) return;
    setState({ trail, pageError: null });
    if (place.page === "scheduled") await loadSchedules();
    if (place.page === "plugins") plugins.load();
    if (place.page !== "chat") return;
    if (place.chatId !== null) await showChat(place.chatId);
    else if (getState().chatId !== null) await showNewChat();
  }

  async function deleteChats(chatIds: readonly string[]): Promise<void> {
    for (const chatId of chatIds) {
      const deleted = await api.chats.delete(chatId);
      if (!deleted.ok) {
        report(deleted.error);
        continue;
      }
      setState({
        trail: forget(getState().trail, chatId),
        drafts: write(getState().drafts, chatId, ""),
      });
      // The chat view is emptied, without leaving the page being looked at.
      if (chatId === getState().chatId) await showNewChat();
      // Last: leaving the chat puts its files in its box.
      forgetChat(chatId);
    }
    await loadChats();
  }

  async function setFlag(
    chatIds: readonly string[],
    flag: ChatFlag,
    value: boolean,
  ): Promise<void> {
    for (const chatId of chatIds) {
      const set = await api.chats.setFlag(chatId, flag, value);
      if (!set.ok) report(set.error);
    }
    await loadChats();
  }

  async function setProject(
    chatId: string,
    projectId: string | null,
  ): Promise<void> {
    const moved = await api.chats.setProject(chatId, projectId);
    if (!moved.ok) report(moved.error);
    await loadChats();
  }

  /** Shows what went wrong, and what the sections and their chats are now (F32). */
  async function changeSections(
    change: Promise<Result<unknown>>,
  ): Promise<void> {
    const done = await change;
    if (!done.ok) report(done.error);
    await loadChats();
  }

  async function createSection(
    name: string,
    chatId: string | null,
  ): Promise<Result<unknown>> {
    const saved = await api.sections.save({ sectionId: null, name });
    return saved.ok && chatId !== null
      ? api.chats.setSection(chatId, saved.value.sectionId)
      : saved;
  }

  async function exportData(): Promise<boolean> {
    const done = await api.data.export();
    if (!done.ok) report(done.error);
    return done.ok && done.value.isSaved;
  }

  async function dataSize(): Promise<number | null> {
    const found = await api.data.size();
    return found.ok ? found.value : null;
  }

  async function openLink(url: string): Promise<void> {
    const opened = await api.shell.openExternal(url);
    if (!opened.ok) report(opened.error);
  }

  /** True when the text reached the clipboard. */
  async function copy(text: string): Promise<boolean> {
    return (await api.shell.copyText(text)).ok;
  }

  return {
    ...store,
    plugins,
    /** The "+" menu was opened (F22). */
    suggestFiles: (query: string) => void suggestFiles(query),
    openAddMenu: () => {
      plugins.loadCommands();
      void plugins.loadOfChat(shownChatId());
    },
    skills,
    copy,
    currentFile,
    start,
    sendDraft: () => void sendDraft(),
    setDraft,
    unqueue,
    stop,
    selectFolder,
    pickFolder,
    confirmTrust,
    newChat,
    setTheme: (theme: Theme) => void setTheme(theme),
    redetect: () => void redetect(),
    exportData,
    dataSize,
    openDataFolder: () => void api.shell.openDataFolder(),
    showSettings,
    showImport: (isImportOpen: boolean) => {
      setState({ isImportOpen });
    },
    /** For the import panel; the list of chats follows an import (F34). */
    sessions: {
      list: () => api.sessions.list(),
      import: async (sessionIds: readonly string[]) => {
        const done = await api.sessions.import(sessionIds);
        await loadChats();
        return done;
      },
      cancel: () => api.sessions.cancel(),
      onProgress: (listener: (progress: ImportProgress) => void) =>
        api.sessions.onProgress(listener),
    },
    showUpdates: (isUpdateOpen: boolean) => {
      setState({ isUpdateOpen });
    },
    /** For the updates panel; every step is a click (F37). */
    updates: {
      check: () => api.updates.check(),
      download: () => api.updates.download(),
      install: () => api.updates.install(),
      onProgress: (listener: (percent: number) => void) =>
        api.updates.onProgress(listener),
    },
    chooseChatFolder,
    setChatFolder: (folderId: string) => void setChatFolder(folderId),
    loadUsage: () => void loadUsage(),
    loadAccount: () => void loadAccount(),
    setPreferences: (change: Partial<Preferences>) =>
      void setPreferences(change),
    pickAttachments: () => void pickAttachments(),
    previewAttachment: (attachmentId: string) =>
      api.attachments.preview(attachmentId),
    saveAttachment: (attachmentId: string) =>
      api.attachments.save(attachmentId),
    /** A file of a message in the chat that is shown. */
    previewSentAttachment: (attachmentId: string) =>
      api.attachments.preview(attachmentId, getState().chatId ?? undefined),
    saveSentAttachment: (attachmentId: string) =>
      api.attachments.save(attachmentId, getState().chatId ?? undefined),
    showMadeFile: (item: Attachment) => {
      showTab(madeTab(item));
    },
    showStepFile: (toolUseId: string, path: string) => {
      showTab(fileTab(toolUseId, path));
    },
    /** The header's button: shows the outputs, or closes them when on show (F48). */
    toggleOutputs: () => {
      const { panel, chatId } = getState();
      const isShown =
        panel?.chatId === chatId && panel.active === OUTPUTS_TAB.key;
      if (isShown && !isHidden(panel)) {
        setState({ panel: closeTab(panel) });
        return;
      }
      showTab(OUTPUTS_TAB);
      // The connectors are asked for, as the "+" menu does.
      void plugins.loadOfChat(shownChatId());
    },
    readStepFile: (toolUseId: string) =>
      api.steps.read(getState().chatId ?? "", toolUseId),
    selectTab: (key: string) => {
      const { panel } = getState();
      if (panel !== null) setState({ panel: { ...panel, active: key } });
    },
    closeTab: () => {
      const { panel } = getState();
      if (panel !== null) setState({ panel: closeTab(panel) });
    },
    toggleWide: () => {
      const { panel } = getState();
      if (panel !== null) {
        setState({ panel: { ...panel, isWide: !panel.isWide } });
      }
    },
    openMadeFile: (attachmentId: string) =>
      api.attachments.open(attachmentId, getState().chatId ?? ""),
    revealMadeFile: (attachmentId: string) =>
      api.attachments.reveal(attachmentId, getState().chatId ?? ""),
    previewUndo: (checkpoint: string) =>
      api.undo.preview(getState().chatId ?? "", checkpoint),
    undo: (checkpoint: string) =>
      api.undo.run(getState().chatId ?? "", checkpoint),
    openStepInEditor: (toolUseId: string) =>
      api.steps.openInEditor(getState().chatId ?? "", toolUseId),
    addFiles: (files: readonly File[]) => void addFiles(files),
    removeAttachment,
    openChat: (chatId: string) => void openChat(chatId),
    /** Another window may have changed the mode, the chats or the sections (F29). */
    refresh: () => {
      void refreshMode();
      void loadChats();
    },
    knownFolders,
    addKnownFolder,
    removeKnownFolder,
    showClaudeSettings: () => void showClaudeSettings(),
    linkChat: (chatId: string, action: "copyLink" | "openWindow" | "export") =>
      void linkChat(chatId, action),
    renameChat: (chatId: string, title: string) =>
      void renameChat(chatId, title),
    deleteChats: (chatIds: readonly string[]) => void deleteChats(chatIds),
    setFlag: (chatIds: readonly string[], flag: ChatFlag, value: boolean) =>
      void setFlag(chatIds, flag, value),
    setProject: (chatId: string, projectId: string | null) =>
      void setProject(chatId, projectId),
    sections: {
      create: (name: string, chatId: string | null) =>
        void changeSections(createSection(name, chatId)),
      rename: (sectionId: string, name: string) =>
        void changeSections(api.sections.save({ sectionId, name })),
      move: (sectionId: string, by: -1 | 1) =>
        void changeSections(api.sections.move(sectionId, by)),
      remove: (sectionId: string) =>
        void changeSections(api.sections.delete(sectionId)),
      put: (chatId: string, sectionId: string | null) =>
        void changeSections(api.chats.setSection(chatId, sectionId)),
    },
    toggleIncognito: () => void toggleIncognito(),
    editMessage: (text: string) => {
      setDraft(text);
      setState({ edits: getState().edits + 1 });
    },
    saveProject,
    folders: { pick: pickProjectFolder, trust: trustFolder },
    saveSchedule: (draft: ScheduleDraft) =>
      changeSchedules(api.schedules.save(draft)),
    runSchedule: (taskId: string) =>
      void changeSchedules(api.schedules.run(taskId)),
    deleteSchedule: (taskId: string) =>
      void changeSchedules(api.schedules.delete(taskId)),
    showScheduled: () => {
      visitPlace({ page: "scheduled" });
      void loadSchedules();
    },
    newProjectChat: (project: Project) => void newProjectChat(project),
    deleteProject: (projectId: string) => void deleteProject(projectId),
    showPlugins: () => {
      visitPlace({ page: "plugins" });
      plugins.load();
    },
    showProjects: () => {
      visitPlace({ page: "projects" });
    },
    showProject: (projectId: string) => {
      visitPlace({ page: "project", projectId });
    },
    showChats: () => {
      visitPlace({ page: "chats" });
    },
    back: () => void travel(-1),
    forward: () => void travel(1),
    search: (query: string | null) => void search(query),
    setMode: (mode: PermissionMode) => void setMode(mode),
    setModel: (model: ModelChoice) => void setModel(model),
    setEffort: (effort: EffortChoice) => void setEffort(effort),
    dismissError: () => {
      setState({ pageError: null });
    },
    declineTrust: () => {
      setState({ pendingTrust: null });
    },
    answer: (requestId: string, decision: ApprovalDecision) =>
      void answer(requestId, decision),
    retry: () => void send(getState().chat.lastUserText),
    openLink: (url: string) => void openLink(url),
    dismissWarning: () => {
      setState({ isWarningDismissed: true });
    },
  };
}

export type AppStore = ReturnType<typeof createAppStore>;
