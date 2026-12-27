import { useMemo, useState } from "react";
import { SidePanel } from "../features/chat/SidePanel";
import { StepActionsContext } from "../features/chat/step-actions";
import { greeting } from "../features/chat/greeting";
import { FindBar } from "../features/chat/FindBar";
import { MessageList } from "../features/chat/MessageList";
import { Composer } from "../features/composer/Composer";
import { QueuedMessages } from "../features/composer/QueuedMessages";
import { DropOverlay } from "../features/composer/DropOverlay";
import { ModeMenu } from "../features/composer/ModeMenu";
import { ModelMenu } from "../features/composer/ModelMenu";
import { FolderChooser } from "../features/folders/FolderChooser";
import { Icon } from "../ui/icons";
import { ERROR_MESSAGES } from "../features/health/error-messages";
import { ContinueInFolder } from "../features/import/ContinueInFolder";
import type { ChatStatus } from "../../shared/chat";
import type { AppStore } from "../stores/app-store";
import { useSelector } from "../stores/create-store";
import { SkillsOffer } from "../features/plugins/SkillsOffer";
import { UsageMeter } from "../features/chat/UsageMeter";
import { shownText } from "../stores/drafts";
import { queuedFor } from "../stores/queue";
import styles from "./app.module.css";

const STATUS_TEXT: Readonly<Record<ChatStatus, string>> = {
  starting: "Starting…",
  thinking: "Thinking…",
  responding: "",
  finishing: "",
  waiting_approval: "Waiting for your approval",
  idle: "",
};

const NONE: readonly never[] = [];
const NO_CONNECTORS: readonly { name: string; status: string }[] = [];

export function ChatScreen({ store }: { readonly store: AppStore }) {
  const items = useSelector(store, (state) => state.chat.items);
  const status = useSelector(store, (state) => state.chat.status);
  const scripts = useSelector(store, (state) => state.chat.scripts);
  const retry = useSelector(store, (state) => state.chat.retry);
  const folder = useSelector(store, (state) => state.folder);
  const recent = useSelector(store, (state) => state.recent);
  const folderError = useSelector(store, (state) => state.folderError);
  const mode = useSelector(store, (state) => state.mode);
  const model = useSelector(store, (state) => state.model);
  const effort = useSelector(store, (state) => state.effort);
  const catalog = useSelector(store, (state) => state.catalog);
  const isNew = items.length === 0;
  const isIncognito = useSelector(store, (state) => state.isIncognito);
  const project = useSelector(store, (state) => state.project);
  const text = useSelector(store, (state) => shownText(state.drafts));
  const edits = useSelector(store, (state) => state.edits);
  const mentions = useSelector(store, (state) => state.mentions);
  const attachments = useSelector(store, (state) => state.attachments);
  const attachError = useSelector(store, (state) => state.attachError);
  const chatId = useSelector(store, (state) => state.chatId);
  const queue = useSelector(store, (state) =>
    queuedFor(state.queues, state.chatId),
  );
  const isReadOnly = useSelector(store, (state) => state.isReadOnly);
  const wantedFolder = useSelector(store, (state) => state.wantedFolder);
  const hasImported = useSelector(store, (state) =>
    state.chats.some((chat) => chat.isImported === true),
  );
  const name = useSelector(store, (state) =>
    state.preferences.isGreetingByName ? state.preferences.name : "",
  );
  const scrollsOnSend = useSelector(
    store,
    (state) => state.preferences.isScrollingOnSend,
  );
  const view = useSelector(store, (state) => state.preferences.transcriptView);
  const sendKey = useSelector(store, (state) => state.preferences.sendKey);
  const isMemoryOn = useSelector(
    store,
    (state) => state.preferences.isMemoryOn,
  );
  // Chosen once per screen, so the greeting does not change while you type.
  const [pick] = useState(() => Math.random());
  const reported = useSelector(store.plugins, (state) => state.reported);
  const listed = useSelector(store.plugins, (state) => state.ofChat);
  const chatPlace = useSelector(store, (state) => state.chatPlace);
  // Another chat's connectors, an incognito one's among them, are never shown as this
  // one's. On the new-chat screen the list is of the chat started ahead.
  const ofChat = chatId === null || listed?.chatId === chatId ? listed : null;
  const isChatWindow = useSelector(store, (state) => state.isChatWindow);
  // Messages are memoised; a new object each time would draw them all again.
  const files = useMemo(
    () => ({
      load: store.previewSentAttachment,
      save: store.saveSentAttachment,
      show: store.showMadeFile,
      open: store.openMadeFile,
      reveal: store.revealMadeFile,
    }),
    [store],
  );

  const steps = useMemo(
    () => ({
      openInEditor: store.openStepInEditor,
      show: store.showStepFile,
      previewUndo: store.previewUndo,
      undo: store.undo,
    }),
    [store],
  );
  const panel = useSelector(store, (state) =>
    state.panel?.chatId === state.chatId ? state.panel : null,
  );

  const statusLine = (
    <p className={styles["status"]} aria-live="polite">
      {STATUS_TEXT[status]}
    </p>
  );
  const modeMenu = (
    <div className={styles["mode"]}>
      <ModelMenu
        model={model}
        effort={effort}
        catalog={catalog}
        opens={isNew ? "down" : "up"}
        onSelectModel={store.setModel}
        onSelectEffort={store.setEffort}
      />
      <ModeMenu
        mode={mode}
        opens={isNew ? "down" : "up"}
        onSelect={store.setMode}
      />
    </div>
  );
  const composer = (
    <>
      <QueuedMessages
        items={queue}
        onEdit={(id) => {
          store.unqueue(id, true);
        }}
        onRemove={(id) => {
          store.unqueue(id, false);
        }}
      />
      <Composer
        layout={isNew ? "new" : "reply"}
        isBusy={status !== "idle"}
        canQueue={chatId !== null}
        attachments={attachments}
        onAttach={store.pickAttachments}
        onPreview={store.previewAttachment}
        onSave={store.saveAttachment}
        onAddFolder={isNew ? () => void store.pickFolder() : undefined}
        text={text}
        onText={store.setDraft}
        edits={edits}
        onAddFiles={store.addFiles}
        onRemove={store.removeAttachment}
        onSend={store.sendDraft}
        onStop={() => void store.stop()}
        commands={catalog.commands ?? reported?.skills ?? NONE}
        sendKey={sendKey}
        onSlash={store.plugins.loadCommands}
        files={mentions}
        onMention={store.suggestFiles}
        skills={reported?.skills ?? NONE}
        connectors={
          ofChat?.connectors.length
            ? ofChat.connectors
            : (reported?.connectors ?? NO_CONNECTORS)
        }
        onPlus={store.openAddMenu}
        onSwitchConnector={
          !ofChat?.connectors.length
            ? undefined
            : (name, isOn) =>
                void store.plugins.switchConnector(ofChat.chatId, name, isOn)
        }
        isMemoryOn={isMemoryOn}
        onMemory={(isOn) => {
          store.setPreferences({ isMemoryOn: isOn });
        }}
        onShowPlugins={isChatWindow ? undefined : store.showPlugins}
      />
      {attachError !== null && (
        <p role="alert" className={styles["attachError"]}>
          {ERROR_MESSAGES[attachError]}
        </p>
      )}
      <DropOverlay onDrop={store.addFiles} />
    </>
  );

  if (isNew) {
    return (
      <main className={styles["start"]}>
        <div className={styles["newChat"]}>
          <h1 className={styles["greeting"]}>
            {isIncognito
              ? "You're incognito"
              : greeting(new Date(), name, pick)}
          </h1>
          {isIncognito && (
            <p className={styles["status"]}>
              This chat is not saved, listed or searchable
            </p>
          )}
          {project !== null && (
            <p className={styles["status"]}>In project {project.name}</p>
          )}
          {composer}
          <div className={styles["under"]}>
            <FolderChooser
              selected={folder}
              recent={recent}
              onPick={() => void store.pickFolder()}
              onSelect={store.selectFolder}
            />
            {modeMenu}
          </div>
          {folderError !== null && (
            <p role="alert">{ERROR_MESSAGES[folderError]}</p>
          )}
          {statusLine}
          {!isIncognito && !isChatWindow && (
            <SkillsOffer store={store.skills} onOpenLink={store.openLink} />
          )}
          {!hasImported && !isIncognito && !isChatWindow && (
            <button
              type="button"
              className={styles["import"]}
              onClick={() => {
                store.showImport(true);
              }}
            >
              <Icon name="terminal" />
              Import Claude Code sessions
            </button>
          )}
        </div>
      </main>
    );
  }
  return (
    <div className={styles["split"]}>
      <main className={styles["chat"]} inert={panel?.isWide === true}>
        <FindBar key={chatId} />
        <StepActionsContext value={steps}>
          <MessageList
            items={items}
            status={status}
            scripts={scripts}
            retry={retry}
            onOpenLink={store.openLink}
            onRetry={store.retry}
            onEdit={store.editMessage}
            onCopy={store.copy}
            onAnswer={store.answer}
            readFile={store.currentFile}
            files={files}
            scrollsOnSend={scrollsOnSend}
            view={view}
          />
        </StepActionsContext>
        {wantedFolder !== null ? (
          <ContinueInFolder
            key={chatId}
            wantedFolder={wantedFolder}
            onChoose={store.chooseChatFolder}
            onTrust={store.folders.trust}
            onChosen={store.setChatFolder}
          />
        ) : isReadOnly ? (
          <div className={styles["readOnly"]}>
            <p>
              This chat can be read but not continued: Claude Code no longer has
              the conversation, or its folder is gone.
            </p>
            <button type="button" onClick={() => void store.newChat()}>
              Start a new chat in this folder
            </button>
          </div>
        ) : (
          <>
            {composer}
            <div className={styles["foot"]}>
              <span className={styles["disclaimer"]}>
                Claude is AI and can make mistakes.
              </span>
              <UsageMeter store={store} />
              {modeMenu}
            </div>
          </>
        )}
      </main>
      {panel !== null && (
        <SidePanel
          panel={panel}
          files={files}
          outputs={{
            path:
              (chatPlace?.chatId === chatId ? chatPlace.path : folder?.path) ??
              null,
            isMemoryOn: isMemoryOn && !isIncognito,
            // Empty until Claude Code has said, and with no process to ask.
            connectors: ofChat?.connectors.length ? ofChat.connectors : null,
            made: items.flatMap((item) =>
              item.kind === "files" ? item.files : [],
            ),
            onShow: store.showMadeFile,
          }}
          read={store.readStepFile}
          onCopy={store.copy}
          onSelect={store.selectTab}
          onClose={store.closeTab}
          onToggleWide={store.toggleWide}
          isWaiting={items.some(
            (item) => item.kind === "approval" && item.decision === undefined,
          )}
        />
      )}
    </div>
  );
}
