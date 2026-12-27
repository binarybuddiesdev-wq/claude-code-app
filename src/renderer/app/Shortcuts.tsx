import { useEffect } from "react";
import { arrange } from "../features/sidebar/arrange";
import { nextChat } from "../features/sidebar/next-chat";
import { loadView } from "../features/sidebar/view-cache";
import type { AppStore } from "../stores/app-store";
import { keepFocusInside } from "../ui/Dialog";
import styles from "../ui/dialog.module.css";

const KEYS = [
  ["Enter", "Send the message"],
  ["Shift+Enter", "New line"],
  ["Esc", "Stop the reply, or close what is open"],
  ["Ctrl+N", "New chat"],
  ["Ctrl+W", "Close the chat"],
  ["Ctrl+Shift+[", "Previous chat"],
  ["Ctrl+Shift+]", "Next chat"],
  ["Ctrl+F", "Find in the chat"],
  ["Ctrl+K", "Search chats"],
  ["Ctrl+U", "Upload a file"],
  ["Ctrl+B", "Show or hide the sidebar"],
  ["Ctrl+,", "Settings"],
  ["Alt+Left, Alt+Right", "Back, forward"],
  ["Ctrl+0, Ctrl++, Ctrl+-", "Text size"],
  ["F11", "Full screen"],
  ["Ctrl+/", "This list"],
] as const;

/** The keys that move between chats, and the list of every key (F44). */
export function Shortcuts(props: {
  readonly store: AppStore;
  /** Held by the app, which makes what is behind the list inert. */
  readonly isListed: boolean;
  readonly onList: (isListed: boolean) => void;
}) {
  const { store, isListed, onList } = props;
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!event.ctrlKey || event.altKey) return;
      const state = store.getState();
      if (state.pendingTrust !== null || state.isChatWindow) return;
      // Not out from under a dialog.
      if (document.querySelector("[aria-modal]") !== null) return;
      if (event.key === "/") {
        event.preventDefault();
        onList(true);
        return;
      }
      const place = state.trail.places[state.trail.at];
      // The one asked for, which may still be opening. An incognito chat has no place.
      const openId =
        (place?.page === "chat" ? place.chatId : null) ?? state.chatId;
      if (event.code === "KeyW" && !event.shiftKey) {
        event.preventDefault();
        if (place?.page === "chat" && openId !== null) {
          void store.newChat();
        }
        return;
      }
      const step = { BracketLeft: -1, BracketRight: 1 }[event.code];
      if (!event.shiftKey || (step !== 1 && step !== -1)) return;
      event.preventDefault();
      const listed = arrange(
        state.chats,
        loadView(),
        state.projects,
        state.sections,
        new Date(),
      ).flatMap((group) => group.chats);
      const next = nextChat(listed, openId, step);
      if (next !== undefined) store.openChat(next);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
    };
  }, [store, onList]);
  if (!isListed) return null;
  const close = () => {
    onList(false);
  };
  return (
    <div
      className={styles["backdrop"]}
      onClick={(event) => {
        if (event.target === event.currentTarget) close();
      }}
      onKeyDown={(event) => {
        keepFocusInside(event);
        if (event.key !== "Escape") return;
        // It closes this, and does not also stop the reply.
        event.stopPropagation();
        close();
      }}
    >
      <div
        className={styles["dialog"]}
        role="dialog"
        aria-modal="true"
        aria-labelledby="shortcuts-title"
      >
        <h2 id="shortcuts-title">Keyboard shortcuts</h2>
        <dl className={styles["keys"]}>
          {KEYS.map(([key, does]) => (
            <div key={key}>
              <dt>{does}</dt>
              <dd>
                <kbd>{key}</kbd>
              </dd>
            </div>
          ))}
        </dl>
        <div className={styles["actions"]}>
          <button type="button" autoFocus onClick={close}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
