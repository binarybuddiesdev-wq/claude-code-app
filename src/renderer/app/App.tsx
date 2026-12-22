import { useEffect } from "react";
import { TrustDialog } from "../features/folders/TrustDialog";
import { HealthScreen } from "../features/health/HealthScreen";
import { SettingsDialog } from "../features/settings/SettingsDialog";
import { Sidebar } from "../features/sidebar/Sidebar";
import type { AppStore } from "../stores/app-store";
import { useSelector } from "../stores/create-store";
import { Icon } from "../ui/icons";
import styles from "./app.module.css";
import { ChatScreen } from "./ChatScreen";
import { ErrorBoundary } from "./ErrorBoundary";
import { useSidebar } from "./use-sidebar";

export function App({ store }: { readonly store: AppStore }) {
  const health = useSelector(store, (state) => state.health);
  const isWarningDismissed = useSelector(
    store,
    (state) => state.isWarningDismissed,
  );
  const folder = useSelector(store, (state) => state.folder);
  const pendingTrust = useSelector(store, (state) => state.pendingTrust);
  const chatId = useSelector(store, (state) => state.chatId);
  const chats = useSelector(store, (state) => state.chats);
  const found = useSelector(store, (state) => state.found);
  const query = useSelector(store, (state) => state.query);
  const activity = useSelector(store, (state) => state.activity);
  const chatTitle = useSelector(store, (state) => {
    const saved = state.chats.find((chat) => chat.chatId === state.chatId);
    if (saved !== undefined) return saved.title;
    const first = state.chat.items[0];
    // F8: the first 50 characters of the first message.
    return first?.kind === "user" ? first.text.slice(0, 50) : null;
  });
  const theme = useSelector(store, (state) => state.theme);
  const model = useSelector(store, (state) => state.model);
  const mode = useSelector(store, (state) => state.mode);
  const isSettingsOpen = useSelector(store, (state) => state.isSettingsOpen);
  const sidebar = useSidebar();
  const toggleSidebar = sidebar.toggle;
  // A new chat gets a fresh boundary and composer.
  const chatKey = useSelector(store, (state) => state.chatId ?? "new");

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (store.getState().pendingTrust !== null) return;
      if (event.key === "Escape") void store.stop();
      if (event.ctrlKey && event.key.toLowerCase() === "b") {
        event.preventDefault();
        toggleSidebar();
      }
      if (event.ctrlKey && event.key.toLowerCase() === "n") {
        event.preventDefault();
        void store.newChat();
      }
      if (event.ctrlKey && event.key === ",") {
        event.preventDefault();
        store.showSettings(true);
      }
      if (event.ctrlKey && event.key.toLowerCase() === "k") {
        event.preventDefault();
        if (!sidebar.isOpen) toggleSidebar();
        store.search(store.getState().query ?? "");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
    };
  }, [store, toggleSidebar, sidebar.isOpen]);

  if (health.kind === "checking") {
    return (
      <main className={styles["center"]}>
        <div className={styles["drag"]} />
        Checking Claude Code…
      </main>
    );
  }
  if (health.kind === "failed") {
    return (
      <HealthScreen code={health.code} onRetry={() => void store.start()} />
    );
  }
  return (
    <ErrorBoundary>
      <div
        className={styles["shell"]}
        inert={pendingTrust !== null || isSettingsOpen}
      >
        {sidebar.isOpen && (
          <Sidebar
            chats={chats}
            found={found}
            query={query}
            activity={activity}
            shownChatId={chatId}
            onSearch={store.search}
            onOpen={store.openChat}
            onRename={store.renameChat}
            onDelete={store.deleteChat}
            onToggle={toggleSidebar}
            onSettings={() => {
              store.showSettings(true);
            }}
            onNewChat={() => void store.newChat()}
          />
        )}
        <div className={styles["main"]}>
          <header
            className={styles[chatTitle === null ? "header" : "openHeader"]}
          >
            {!sidebar.isOpen && (
              <button
                type="button"
                aria-label="Open sidebar"
                title="Open sidebar (Ctrl+B)"
                onClick={toggleSidebar}
              >
                <Icon name="sidebar" />
              </button>
            )}
            {chatTitle !== null && (
              <strong className={styles["title"]}>{chatTitle}</strong>
            )}
            {chatTitle !== null && folder !== null && (
              <span className={styles["folder"]} title={folder.path}>
                {folder.name}
              </span>
            )}
          </header>
          {health.isOutdated && !isWarningDismissed && (
            <div className={styles["warning"]} role="status">
              Claude Code {health.version} is older than the version this app
              was tested with.
              <button type="button" onClick={store.dismissWarning}>
                Dismiss
              </button>
            </div>
          )}
          <ErrorBoundary key={chatKey === "new" ? "new" : "open"}>
            <ChatScreen store={store} />
          </ErrorBoundary>
        </div>
      </div>
      {isSettingsOpen && (
        <SettingsDialog
          theme={theme}
          model={model}
          mode={mode}
          claudePath={health.path}
          onTheme={store.setTheme}
          onModel={store.setModel}
          onMode={store.setMode}
          onRedetect={store.redetect}
          onOpenData={store.openDataFolder}
          onClose={() => {
            store.showSettings(false);
          }}
        />
      )}
      {pendingTrust !== null && (
        <TrustDialog
          path={pendingTrust.path}
          onTrust={() => void store.confirmTrust()}
          onCancel={store.declineTrust}
        />
      )}
    </ErrorBoundary>
  );
}
