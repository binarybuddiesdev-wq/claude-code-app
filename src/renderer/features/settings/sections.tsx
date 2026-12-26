import { CodeThemes } from "./code-themes-row";
import type { Folder } from "../../../shared/ipc";
import { useEffect, useState } from "react";
import type { ModelChoice } from "../../../shared/chat";
import type { AppStore } from "../../stores/app-store";
import { useSelector } from "../../stores/create-store";
import { Dialog } from "../../ui/Dialog";
import { Icon } from "../../ui/icons";
import { MODES } from "../composer/ModeMenu";
import { MODELS } from "../composer/ModelMenu";
import { Choice, Row, Toggle } from "./controls";
import styles from "./settings.module.css";

interface Section {
  readonly store: AppStore;
}

const THEMES = [
  { id: "system", label: "Match system", icon: "monitor" },
  { id: "light", label: "Light", icon: "sun" },
  { id: "dark", label: "Dark", icon: "moon" },
] as const;

export function Appearance({ store }: Section) {
  const theme = useSelector(store, (state) => state.theme);
  const preferences = useSelector(store, (state) => state.preferences);
  return (
    <>
      <h3>General</h3>
      <Row title="Theme">
        <div className={styles["segmented"]} role="group" aria-label="Theme">
          {THEMES.map(({ id, label, icon }) => (
            <button
              key={id}
              type="button"
              aria-label={label}
              aria-pressed={theme === id}
              onClick={() => {
                store.setTheme(id);
              }}
            >
              <Icon name={icon} />
            </button>
          ))}
        </div>
      </Row>
      <Choice
        label="Interface font"
        value={preferences.interfaceFont}
        options={[
          { id: "default", label: "Default" },
          { id: "system", label: "System" },
          { id: "serif", label: "Serif" },
        ]}
        onChange={(interfaceFont) => {
          store.setPreferences({ interfaceFont });
        }}
      />
      <Choice
        label="Response font"
        value={preferences.chatFont}
        options={[
          { id: "sans", label: "Sans serif" },
          { id: "serif", label: "Serif" },
        ]}
        onChange={(chatFont) => {
          store.setPreferences({ chatFont });
        }}
      />
      <Choice
        label="Transcript width"
        value={preferences.transcriptWidth}
        options={[
          { id: "narrow", label: "Narrow" },
          { id: "medium", label: "Medium" },
          { id: "wide", label: "Wide" },
        ]}
        onChange={(transcriptWidth) => {
          store.setPreferences({ transcriptWidth });
        }}
      />
      <Choice
        label="Zoom"
        value={preferences.textSize}
        options={[
          { id: "small", label: "90%" },
          { id: "default", label: "100%" },
          { id: "large", label: "115%" },
        ]}
        onChange={(textSize) => {
          store.setPreferences({ textSize });
        }}
      />
      <h3>Accessibility</h3>
      <Choice
        label="Motion"
        value={preferences.motion}
        options={[
          { id: "system", label: "System" },
          { id: "reduced", label: "Reduced" },
        ]}
        onChange={(motion) => {
          store.setPreferences({ motion });
        }}
      />
      <Choice
        label="Contrast"
        value={preferences.contrast}
        options={[
          { id: "system", label: "System" },
          { id: "increased", label: "Increased" },
        ]}
        onChange={(contrast) => {
          store.setPreferences({ contrast });
        }}
      />
      <Choice
        label="Popups"
        value={preferences.popups}
        options={[
          { id: "stay", label: "On-screen" },
          { id: "auto", label: "Auto-dismiss" },
        ]}
        onChange={(popups) => {
          store.setPreferences({ popups });
        }}
      />
      <Toggle
        label="Dynamic conversations (virtualization)"
        hint="Older messages are drawn only when you scroll to them."
        isOn={preferences.isVirtualized}
        onChange={(isVirtualized) => {
          store.setPreferences({ isVirtualized });
        }}
      />
      <Toggle
        label="Scroll to the bottom on send"
        hint="Turn this off to stay where you are reading."
        isOn={preferences.isScrollingOnSend}
        onChange={(isScrollingOnSend) => {
          store.setPreferences({ isScrollingOnSend });
        }}
      />
      <Toggle
        label="Single-key shortcuts"
        hint="Start typing anywhere to write a message, and press / to search a list. Turn this off if dictation or stray keys move you away from what you're doing."
        isOn={preferences.isUsingSingleKeys}
        onChange={(isUsingSingleKeys) => {
          store.setPreferences({ isUsingSingleKeys });
        }}
      />
      <h3>Code</h3>
      <CodeThemes
        preferences={preferences}
        onChange={(change) => {
          store.setPreferences(change);
        }}
      />
      <Row title="Code font">
        <input
          type="text"
          aria-label="Code font"
          placeholder="e.g. JetBrains Mono"
          maxLength={60}
          defaultValue={preferences.codeFont}
          onBlur={(event) => {
            // Only what a font name can hold; the field shows what was kept.
            const codeFont = event.target.value.replace(/[^\w .-]/g, "").trim();
            event.target.value = codeFont;
            store.setPreferences({ codeFont });
          }}
        />
      </Row>
      <Choice
        label="Code font size"
        value={preferences.codeFontSize}
        options={[
          { id: "12", label: "12 px" },
          { id: "13", label: "Default · 13 px" },
          { id: "14", label: "14 px" },
          { id: "16", label: "16 px" },
        ]}
        onChange={(codeFontSize) => {
          store.setPreferences({ codeFontSize });
        }}
      />
    </>
  );
}

export function YourClaude({ store }: Section) {
  const preferences = useSelector(store, (state) => state.preferences);
  return (
    <>
      <h3>Instructions</h3>
      <p>Claude keeps these in mind in every new chat.</p>
      <textarea
        aria-label="Instructions"
        rows={4}
        maxLength={20_000}
        value={preferences.instructions}
        placeholder="e.g. keep explanations brief and to the point"
        onChange={(event) => {
          store.setPreferences({ instructions: event.target.value });
        }}
      />
    </>
  );
}

export function Notifications({ store }: Section) {
  const preferences = useSelector(store, (state) => state.preferences);
  return (
    <>
      <h3>Notifications</h3>
      <p>Shown while the window is in the background.</p>
      <Toggle
        label="Finished responses"
        isOn={preferences.isNotifyingReplies}
        onChange={(isNotifyingReplies) => {
          store.setPreferences({ isNotifyingReplies });
        }}
      />
      <Toggle
        label="Questions and permission requests"
        isOn={preferences.isNotifyingApprovals}
        onChange={(isNotifyingApprovals) => {
          store.setPreferences({ isNotifyingApprovals });
        }}
      />
    </>
  );
}

function ExportRow({ store }: Section) {
  const [isDone, setDone] = useState(false);
  return (
    <Row
      title="Export data"
      hint={
        isDone
          ? "Saved to the folder you chose"
          : "Your chats and projects, as one JSON file"
      }
    >
      <button
        type="button"
        onClick={() => {
          setDone(false);
          void store.exportData().then(setDone);
        }}
      >
        Export data
      </button>
    </Row>
  );
}

export function Privacy({
  store,
  onAnswered,
}: Section & { readonly onAnswered: () => void }) {
  const chats = useSelector(store, (state) => state.chats);
  const [isAsking, setAsking] = useState(false);
  return (
    <>
      <h3>Privacy</h3>
      <p>
        Chats and settings are kept on this PC. The app sends nothing anywhere
        itself; only Claude Code talks to the network.
      </p>
      <Row title="How Anthropic handles your data">
        <span className={styles["buttons"]}>
          <button
            type="button"
            onClick={() => {
              store.openLink("https://privacy.anthropic.com");
            }}
          >
            Privacy Center
          </button>
          <button
            type="button"
            onClick={() => {
              store.openLink("https://www.anthropic.com/legal/privacy");
            }}
          >
            Privacy Policy
          </button>
        </span>
      </Row>
      <Row title="Help improve AI models" hint="A setting of your account">
        <button
          type="button"
          onClick={() => {
            store.openLink("https://claude.ai/settings/data-privacy-controls");
          }}
        >
          Manage on claude.ai
        </button>
      </Row>
      <h3>Your data</h3>
      <ExportRow store={store} />
      <Row title="Data folder">
        <button type="button" onClick={store.openDataFolder}>
          Open data folder
        </button>
      </Row>
      <Row title="Delete all chats" hint={`${String(chats.length)} saved`}>
        <button
          type="button"
          className={styles["danger"]}
          disabled={chats.length === 0}
          onClick={() => {
            setAsking(true);
          }}
        >
          Delete all
        </button>
      </Row>
      {isAsking && (
        <Dialog
          title="Delete all chats?"
          confirm="Delete all"
          isEscapable
          onCancel={() => {
            setAsking(false);
            onAnswered();
          }}
          onConfirm={() => {
            setAsking(false);
            onAnswered();
            store.deleteChats(chats.map((chat) => chat.chatId));
          }}
        >
          <p>Every chat and its attachments are removed from this PC.</p>
        </Dialog>
      )}
    </>
  );
}

const VIEWS = [
  { id: "normal", label: "Normal" },
  { id: "focus", label: "Focus" },
  { id: "thinking", label: "Thinking" },
  { id: "verbose", label: "Verbose" },
] as const;

function Folders({ store }: Section) {
  const [folders, setFolders] = useState<readonly Folder[]>([]);
  const load = () => store.knownFolders().then(setFolders);
  useEffect(() => {
    void store.knownFolders().then(setFolders);
  }, [store]);
  return (
    <>
      <Row title="Folders" hint="Removing one deletes nothing on this PC.">
        <button
          type="button"
          onClick={() => void store.addKnownFolder().then(load)}
        >
          Add folder
        </button>
      </Row>
      {folders.map((folder) => (
        <Row key={folder.folderId} title={folder.name} hint={folder.path}>
          <button
            type="button"
            aria-label={`Remove ${folder.name}`}
            onClick={() =>
              void store.removeKnownFolder(folder.folderId).then(load)
            }
          >
            Remove
          </button>
        </Row>
      ))}
    </>
  );
}

export function Code({
  store,
  onEditInstructions,
  onOpenAppearance,
  onOpenAccount,
}: Section & {
  readonly onOpenAccount: () => void;
  readonly onEditInstructions: () => void;
  readonly onOpenAppearance: () => void;
}) {
  const model = useSelector(store, (state) => state.model);
  const mode = useSelector(store, (state) => state.mode);
  const catalog = useSelector(store, (state) => state.catalog);
  const health = useSelector(store, (state) => state.health);
  const sendKey = useSelector(store, (state) => state.preferences.sendKey);
  const archiveAfter = useSelector(
    store,
    (state) => state.preferences.archiveAfter,
  );
  const view = useSelector(store, (state) => state.preferences.transcriptView);
  const listed = (value: string) =>
    catalog.models.find((each) => each.value === value)?.name;
  const models: readonly {
    readonly id: ModelChoice;
    readonly label: string;
  }[] = [
    ...MODELS.map(({ id, label }) => ({ id, label: listed(id) ?? label })),
    ...catalog.models
      .filter((each) => each.isOlder === true)
      .map(({ value, name }) => ({ id: value, label: name })),
  ];
  return (
    <>
      <h3>Your setup</h3>
      <Row title="Personal instructions">
        <button type="button" onClick={onEditInstructions}>
          Edit
        </button>
      </Row>
      <Row title="All settings" hint="Claude Code's own settings.json">
        <button type="button" onClick={store.showClaudeSettings}>
          Show file
        </button>
      </Row>
      <h3>Claude Code</h3>
      <Row
        title="Import Claude Code sessions"
        hint="Copy conversations held in a terminal into the app"
      >
        <button
          type="button"
          onClick={() => {
            store.showSettings(false);
            store.showImport(true);
          }}
        >
          Import
        </button>
      </Row>
      <Row
        title="Default transcript view"
        hint="Focus leaves out the steps Claude takes; Thinking and Verbose unfold them. /focus switches too."
      >
        <div
          className={styles["segmented"]}
          role="group"
          aria-label="Default transcript view"
        >
          {VIEWS.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              aria-pressed={view === id}
              onClick={() => {
                store.setPreferences({ transcriptView: id });
              }}
            >
              {label}
            </button>
          ))}
        </div>
      </Row>
      <Row title="Code theme and font">
        <button type="button" onClick={onOpenAppearance}>
          Open Appearance
        </button>
      </Row>
      <Row title="Claude Code sign-ins">
        <button type="button" onClick={onOpenAccount}>
          Open Account
        </button>
      </Row>
      <Choice
        label="Archive inactive sessions"
        isFilled
        hint="Pinned and running chats stay. Nothing is deleted."
        value={archiveAfter}
        options={[
          { id: "never", label: "Never" },
          { id: "1", label: "After 1 day" },
          { id: "7", label: "After 7 days" },
          { id: "30", label: "After 30 days" },
        ]}
        onChange={(chosen) => {
          store.setPreferences({ archiveAfter: chosen });
        }}
      />
      <Choice
        label="Default model"
        isFilled
        value={model}
        options={models}
        onChange={store.setModel}
      />
      <Choice
        label="Default permission mode"
        isFilled
        hint={MODES.find(({ id }) => id === mode)?.description}
        value={mode}
        options={MODES}
        onChange={store.setMode}
      />
      <Choice
        label="Send messages with"
        isFilled
        hint="Shift+Enter always starts a new line"
        value={sendKey}
        options={[
          { id: "enter", label: "Enter" },
          { id: "ctrl-enter", label: "Ctrl+Enter" },
        ]}
        onChange={(chosen) => {
          store.setPreferences({ sendKey: chosen });
        }}
      />
      {health.kind === "ready" && (
        <Row title={`Claude Code ${health.version}`} hint={health.path}>
          <button type="button" onClick={store.redetect}>
            Re-detect
          </button>
        </Row>
      )}
      <Folders store={store} />
    </>
  );
}

const SHORTCUTS = [
  ["New chat", "Ctrl+N"],
  ["Search chats", "Ctrl+K"],
  ["Show or hide the sidebar", "Ctrl+B"],
  ["Attach files", "Ctrl+U"],
  ["Settings", "Ctrl+,"],
  ["Stop the reply", "Esc"],
  ["Back and forward", "Alt+← and Alt+→"],
  ["Commands", "/"],
] as const;

const megabytes = (bytes: number) => `${(bytes / 1_048_576).toFixed(1)} MB`;

export function DesktopApp({ store }: Section) {
  const preferences = useSelector(store, (state) => state.preferences);
  const version = useSelector(store, (state) => state.appVersion);
  const [isListing, setListing] = useState(false);
  const [size, setSize] = useState<number | null>(null);
  useEffect(() => {
    void store.dataSize().then(setSize);
  }, [store]);
  return (
    <>
      <h3>Desktop app</h3>
      <Row title="Claude Code App version">
        <span>{version}</span>
        <button
          type="button"
          onClick={() => {
            store.showSettings(false);
            store.showUpdates(true);
          }}
        >
          Check for updates
        </button>
      </Row>
      <Toggle
        label="Run on startup"
        hint="Start the app when you sign in to Windows"
        isOn={preferences.isOpenAtLogin}
        onChange={(isOpenAtLogin) => {
          store.setPreferences({ isOpenAtLogin });
        }}
      />
      <Toggle
        label="Keep computer awake"
        hint="So scheduled tasks can run while you are away"
        isOn={preferences.isKeepingAwake}
        onChange={(isKeepingAwake) => {
          store.setPreferences({ isKeepingAwake });
        }}
      />
      <Toggle
        label="Keep running in the system tray"
        hint="Closing the window keeps scheduled tasks and replies going"
        isOn={preferences.isKeptInTray}
        onChange={(isKeptInTray) => {
          store.setPreferences({ isKeptInTray });
        }}
      />
      <Toggle
        label="Quick entry shortcut (Ctrl+Alt+Space)"
        hint="Open the app from anywhere. Does nothing while another app, such as the Claude desktop app, holds these keys"
        isOn={preferences.isQuickEntry}
        onChange={(isQuickEntry) => {
          store.setPreferences({ isQuickEntry });
        }}
      />
      <Row
        title="Space used on this computer"
        hint="Chats and their attachments"
      >
        <span>{size === null ? "" : megabytes(size)}</span>
      </Row>
      <Row title="Keyboard shortcuts">
        <button
          type="button"
          aria-expanded={isListing}
          onClick={() => {
            setListing(!isListing);
          }}
        >
          {isListing ? "Hide" : "Show"}
        </button>
      </Row>
      {isListing &&
        SHORTCUTS.map(([action, keys]) => (
          <Row key={action} title={action}>
            <kbd>{keys}</kbd>
          </Row>
        ))}
    </>
  );
}
