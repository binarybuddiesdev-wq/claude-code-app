import { MessageList } from "../features/chat/MessageList";
import { Composer } from "../features/composer/Composer";
import { FolderChooser } from "../features/folders/FolderChooser";
import { ERROR_MESSAGES } from "../features/health/error-messages";
import type { ChatStatus } from "../../shared/chat";
import type { AppStore } from "../stores/app-store";
import { useSelector } from "../stores/create-store";
import styles from "./app.module.css";

const STATUS_TEXT: Readonly<Record<ChatStatus, string>> = {
  starting: "Starting…",
  thinking: "Thinking…",
  responding: "",
  waiting_approval:
    "Waiting for approval. Approving arrives in a later version; press Stop to cancel.",
  idle: "",
};

export function ChatScreen({ store }: { readonly store: AppStore }) {
  const items = useSelector(store, (state) => state.chat.items);
  const status = useSelector(store, (state) => state.chat.status);
  const folder = useSelector(store, (state) => state.folder);
  const recent = useSelector(store, (state) => state.recent);
  const folderError = useSelector(store, (state) => state.folderError);
  const isNew = items.length === 0;

  return (
    <main className={styles[isNew ? "center" : "chat"]}>
      {isNew ? (
        <>
          <h1>What shall we work on?</h1>
          <FolderChooser
            selected={folder}
            recent={recent}
            onPick={() => void store.pickFolder()}
            onSelect={store.selectFolder}
          />
          {folderError !== null && (
            <p role="alert">{ERROR_MESSAGES[folderError]}</p>
          )}
        </>
      ) : (
        <MessageList
          items={items}
          onOpenLink={store.openLink}
          onRetry={store.retry}
          onCopy={store.copy}
        />
      )}
      <p className={styles["status"]} aria-live="polite">
        {STATUS_TEXT[status]}
      </p>
      <Composer
        canSend={folder !== null}
        isBusy={status !== "idle"}
        placeholder={isNew ? "How can I help you today?" : "Reply to Claude…"}
        onSend={(text) => void store.send(text)}
        onStop={() => void store.stop()}
      />
    </main>
  );
}
