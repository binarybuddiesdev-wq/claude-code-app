import { useState } from "react";
import type { ChatSummary } from "../../../shared/ipc";
import { Dialog } from "../../ui/Dialog";
import { Icon } from "../../ui/icons";
import { ChatRow, type Activity } from "./ChatRow";
import { groupChats } from "./chat-groups";
import styles from "./sidebar.module.css";

export function Sidebar(props: {
  readonly chats: readonly ChatSummary[];
  /** Null while not searching. */
  readonly found: readonly ChatSummary[] | null;
  readonly shownChatId: string | null;
  readonly activity: Readonly<Record<string, Activity>>;
  readonly query: string | null;
  readonly onSearch: (query: string | null) => void;
  readonly onOpen: (chatId: string) => void;
  readonly onRename: (chatId: string, title: string) => void;
  readonly onDelete: (chatId: string) => void;
  readonly onToggle: () => void;
  readonly onNewChat: () => void;
  readonly onSettings: () => void;
}) {
  const [doomed, setDoomed] = useState<ChatSummary | null>(null);
  const { query } = props;
  const groups = groupChats(props.found ?? props.chats, new Date());

  return (
    <nav className={styles["sidebar"]} aria-label="Chats">
      <div className={styles["top"]}>
        <button
          type="button"
          className={styles["iconButton"]}
          aria-label="Close sidebar"
          title="Close sidebar (Ctrl+B)"
          onClick={props.onToggle}
        >
          <Icon name="sidebar" />
        </button>
      </div>
      <button
        type="button"
        className={styles[props.shownChatId === null ? "selected" : "row"]}
        onClick={props.onNewChat}
      >
        <Icon name="plus" />
        New
      </button>
      {query === null ? (
        <button
          type="button"
          className={styles["row"]}
          title="Search (Ctrl+K)"
          onClick={() => {
            props.onSearch("");
          }}
        >
          <Icon name="search" />
          Search
        </button>
      ) : (
        <input
          type="search"
          className={styles["search"]}
          aria-label="Search chats"
          placeholder="Search chats"
          autoFocus
          maxLength={200}
          value={query}
          onChange={(event) => {
            props.onSearch(event.target.value);
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.stopPropagation();
              props.onSearch(null);
            }
          }}
        />
      )}
      <div className={styles["list"]} data-scroll>
        {groups.map((group) => (
          <section key={group.label}>
            <h2 className={styles["label"]}>{group.label}</h2>
            {group.chats.map((chat) => (
              <ChatRow
                key={chat.chatId}
                chat={chat}
                isShown={chat.chatId === props.shownChatId}
                activity={props.activity[chat.chatId]}
                onOpen={() => {
                  props.onOpen(chat.chatId);
                }}
                onRename={(title) => {
                  props.onRename(chat.chatId, title);
                }}
                onDelete={() => {
                  setDoomed(chat);
                }}
              />
            ))}
          </section>
        ))}
        {groups.length === 0 && (
          <p className={styles["hint"]}>
            {props.found === null
              ? "Chats you start will show up here"
              : "No chats found"}
          </p>
        )}
      </div>
      <div className={styles["footer"]}>
        <span>Claude Code App</span>
        <button
          type="button"
          title="Settings (Ctrl+,)"
          onClick={props.onSettings}
        >
          Settings
        </button>
      </div>
      {doomed !== null && (
        <Dialog
          title="Delete this chat?"
          confirm="Delete chat"
          isEscapable
          onConfirm={() => {
            props.onDelete(doomed.chatId);
            setDoomed(null);
          }}
          onCancel={() => {
            setDoomed(null);
          }}
        >
          <p>
            “{doomed.title}” and its history are removed from this app. Files in
            the folder are not touched.
          </p>
        </Dialog>
      )}
    </nav>
  );
}
