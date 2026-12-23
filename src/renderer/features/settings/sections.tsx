import { useState } from "react";
import type { ModelChoice } from "../../../shared/chat";
import type { AppStore } from "../../stores/app-store";
import { useSelector } from "../../stores/create-store";
import { Dialog } from "../../ui/Dialog";
import { MODES } from "../composer/ModeMenu";
import { MODELS } from "../composer/ModelMenu";
import { Choice, Row, Toggle } from "./controls";
import styles from "./settings.module.css";

interface Section {
  readonly store: AppStore;
}

export function General({ store }: Section) {
  const preferences = useSelector(store, (state) => state.preferences);
  return (
    <>
      <Row title="Your name" hint="Used to greet you on a new chat">
        <input
          type="text"
          aria-label="Your name"
          maxLength={50}
          value={preferences.name}
          onChange={(event) => {
            store.setPreferences({ name: event.target.value });
          }}
        />
      </Row>
      <label className={styles["block"]}>
        Personal instructions
        <small>Claude follows these in every new chat.</small>
        <textarea
          rows={5}
          maxLength={20_000}
          value={preferences.instructions}
          placeholder="For example: keep answers short."
          onChange={(event) => {
            store.setPreferences({ instructions: event.target.value });
          }}
        />
      </label>
      <Choice
        label="Send messages with"
        hint="Shift+Enter always starts a new line"
        value={preferences.sendKey}
        options={[
          { id: "enter", label: "Enter" },
          { id: "ctrl-enter", label: "Ctrl+Enter" },
        ]}
        onChange={(sendKey) => {
          store.setPreferences({ sendKey });
        }}
      />
      <Toggle
        label="Notifications"
        hint="When a reply is ready or waits for you, and the window is in the background"
        isOn={preferences.isNotifying}
        onChange={(isNotifying) => {
          store.setPreferences({ isNotifying });
        }}
      />
      <Toggle
        label="Open at login"
        hint="Start the app when you sign in to Windows"
        isOn={preferences.isOpenAtLogin}
        onChange={(isOpenAtLogin) => {
          store.setPreferences({ isOpenAtLogin });
        }}
      />
    </>
  );
}

export function Appearance({ store }: Section) {
  const theme = useSelector(store, (state) => state.theme);
  const preferences = useSelector(store, (state) => state.preferences);
  return (
    <>
      <Choice
        label="Theme"
        value={theme}
        options={[
          { id: "system", label: "Match system" },
          { id: "light", label: "Light" },
          { id: "dark", label: "Dark" },
        ]}
        onChange={store.setTheme}
      />
      <Choice
        label="Text size"
        value={preferences.textSize}
        options={[
          { id: "small", label: "Small" },
          { id: "default", label: "Default" },
          { id: "large", label: "Large" },
        ]}
        onChange={(textSize) => {
          store.setPreferences({ textSize });
        }}
      />
      <Choice
        label="Chat font"
        value={preferences.chatFont}
        options={[
          { id: "sans", label: "Sans serif" },
          { id: "serif", label: "Serif" },
        ]}
        onChange={(chatFont) => {
          store.setPreferences({ chatFont });
        }}
      />
    </>
  );
}

export function Models({ store }: Section) {
  const model = useSelector(store, (state) => state.model);
  const mode = useSelector(store, (state) => state.mode);
  const catalog = useSelector(store, (state) => state.catalog);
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
      <Choice
        label="Default model"
        value={model}
        options={models}
        onChange={store.setModel}
      />
      <Choice
        label="Default permission mode"
        hint={MODES.find(({ id }) => id === mode)?.description}
        value={mode}
        options={MODES}
        onChange={store.setMode}
      />
    </>
  );
}

export function ClaudeCode({ store }: Section) {
  const health = useSelector(store, (state) => state.health);
  if (health.kind !== "ready") return null;
  return (
    <>
      <Row title="Program" hint={health.path}>
        <button type="button" onClick={store.redetect}>
          Re-detect
        </button>
      </Row>
      <Row title="Version">
        <span>{health.version}</span>
      </Row>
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

export function Shortcuts() {
  return (
    <>
      {SHORTCUTS.map(([action, keys]) => (
        <Row key={action} title={action}>
          <kbd>{keys}</kbd>
        </Row>
      ))}
    </>
  );
}

export function Data({ store }: Section) {
  const chats = useSelector(store, (state) => state.chats);
  const version = useSelector(store, (state) => state.appVersion);
  const [isAsking, setAsking] = useState(false);
  return (
    <>
      <Row
        title="Your data"
        hint="Chats and settings are kept on this PC. The app sends nothing anywhere itself."
      >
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
      <Row title="Claude Code App">
        <span>{version}</span>
      </Row>
      {isAsking && (
        <Dialog
          title="Delete all chats?"
          confirm="Delete all"
          isEscapable
          onCancel={() => {
            setAsking(false);
          }}
          onConfirm={() => {
            setAsking(false);
            store.deleteChats(chats.map((chat) => chat.chatId));
          }}
        >
          <p>Every chat and its attachments are removed from this PC.</p>
        </Dialog>
      )}
    </>
  );
}
