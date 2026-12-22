import { useEffect } from "react";
import { TrustDialog } from "../features/folders/TrustDialog";
import { HealthScreen } from "../features/health/HealthScreen";
import { Sidebar } from "../features/sidebar/Sidebar";
import type { AppStore } from "../stores/app-store";
import { useSelector } from "../stores/create-store";
import styles from "./app.module.css";
import { ChatScreen } from "./ChatScreen";
import { ErrorBoundary } from "./ErrorBoundary";

export function App({ store }: { readonly store: AppStore }) {
  const health = useSelector(store, (state) => state.health);
  const isWarningDismissed = useSelector(
    store,
    (state) => state.isWarningDismissed,
  );
  const folder = useSelector(store, (state) => state.folder);
  const pendingTrust = useSelector(store, (state) => state.pendingTrust);
  // A new chat gets a fresh boundary and composer.
  const chatKey = useSelector(store, (state) => state.chatId ?? "new");

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (store.getState().pendingTrust !== null) return;
      if (event.key === "Escape") void store.stop();
      if (event.ctrlKey && event.key.toLowerCase() === "n") {
        event.preventDefault();
        void store.newChat();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
    };
  }, [store]);

  if (health.kind === "checking") {
    return <main className={styles["center"]}>Checking Claude Code…</main>;
  }
  if (health.kind === "failed") {
    return (
      <HealthScreen code={health.code} onRetry={() => void store.start()} />
    );
  }
  return (
    <ErrorBoundary>
      <div className={styles["shell"]} inert={pendingTrust !== null}>
        <Sidebar onNewChat={() => void store.newChat()} />
        <div className={styles["main"]}>
          <header className={styles["header"]}>
            {folder !== null && (
              <>
                <strong>{folder.name}</strong>
                <span title={folder.path}>{folder.path}</span>
              </>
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
