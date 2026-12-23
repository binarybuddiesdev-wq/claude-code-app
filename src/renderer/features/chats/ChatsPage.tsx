import { useState } from "react";
import type { ChatFlag, ChatSummary } from "../../../shared/ipc";
import { Icon } from "../../ui/icons";
import { DeleteDialog } from "../sidebar/DeleteDialog";
import { ago } from "./ago";
import styles from "./chats.module.css";

const TABS = [
  { label: "Active", isArchived: false },
  { label: "Archived", isArchived: true },
] as const;

/** F16. */
export function ChatsPage(props: {
  readonly chats: readonly ChatSummary[];
  readonly onOpen: (chatId: string) => void;
  readonly onNewChat: () => void;
  readonly onSearch: () => void;
  readonly onDelete: (chatIds: readonly string[]) => void;
  readonly onFlag: (
    chatIds: readonly string[],
    flag: ChatFlag,
    value: boolean,
  ) => void;
}) {
  const [isArchived, setArchived] = useState(false);
  /** The ticked chats while selecting, else null. */
  const [ticked, setTicked] = useState<readonly string[] | null>(null);
  const [doomed, setDoomed] = useState<readonly ChatSummary[]>([]);
  const shown = props.chats.filter((chat) => chat.isArchived === isArchived);
  const chosen = shown.filter((chat) => ticked?.includes(chat.chatId));
  const ids = chosen.map((chat) => chat.chatId);
  const now = new Date();

  return (
    <main className={styles["page"]} data-scroll>
      <div className={styles["column"]}>
        <h1 className={styles["title"]}>Recents</h1>
        <div className={styles["bar"]}>
          <div role="tablist" className={styles["tabs"]}>
            {TABS.map((tab) => (
              <button
                key={tab.label}
                type="button"
                role="tab"
                aria-selected={tab.isArchived === isArchived}
                onClick={() => {
                  setArchived(tab.isArchived);
                  setTicked(ticked === null ? null : []);
                }}
              >
                {tab.label}
              </button>
            ))}
          </div>
          {ticked === null ? (
            <>
              <button
                type="button"
                aria-label="Search chats"
                onClick={props.onSearch}
              >
                <Icon name="search" />
              </button>
              <button
                type="button"
                className={styles["button"]}
                onClick={() => {
                  setTicked([]);
                }}
              >
                Select
              </button>
              <button
                type="button"
                className={styles["primary"]}
                onClick={props.onNewChat}
              >
                New chat
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                className={styles["button"]}
                disabled={ids.length === 0}
                onClick={() => {
                  props.onFlag(ids, "isArchived", !isArchived);
                  setTicked(null);
                }}
              >
                {isArchived ? "Unarchive" : "Archive"}
              </button>
              <button
                type="button"
                className={styles["button"]}
                disabled={ids.length === 0}
                onClick={() => {
                  setDoomed(chosen);
                }}
              >
                Delete
              </button>
              <button
                type="button"
                className={styles["button"]}
                onClick={() => {
                  setTicked(null);
                }}
              >
                Cancel
              </button>
            </>
          )}
        </div>
        <ul className={styles["rows"]}>
          {shown.map((chat) => (
            <li key={chat.chatId}>
              {ticked === null ? (
                <button
                  type="button"
                  onClick={() => {
                    props.onOpen(chat.chatId);
                  }}
                >
                  <span>{chat.title}</span>
                  <time dateTime={chat.updatedAt}>
                    {ago(chat.updatedAt, now)}
                  </time>
                </button>
              ) : (
                <label>
                  <input
                    type="checkbox"
                    aria-label={chat.title}
                    checked={ticked.includes(chat.chatId)}
                    onChange={(event) => {
                      setTicked(
                        event.target.checked
                          ? [...ticked, chat.chatId]
                          : ticked.filter((id) => id !== chat.chatId),
                      );
                    }}
                  />
                  <span>{chat.title}</span>
                  <time dateTime={chat.updatedAt}>
                    {ago(chat.updatedAt, now)}
                  </time>
                </label>
              )}
            </li>
          ))}
        </ul>
        {shown.length === 0 && (
          <p className={styles["empty"]}>
            {isArchived ? "Nothing archived" : "No chats yet"}
          </p>
        )}
      </div>
      <DeleteDialog
        chats={doomed}
        onDelete={(chatIds) => {
          props.onDelete(chatIds);
          setTicked(null);
        }}
        onClose={() => {
          setDoomed([]);
        }}
      />
    </main>
  );
}
