import { useState } from "react";
import type { ChatSummary } from "../../../shared/ipc";
import dialog from "../../ui/dialog.module.css";
import { Icon } from "../../ui/icons";
import styles from "./search.module.css";

const SHOWN = 8;

/** F17: type, choose with the arrows, open with Enter. */
export function SearchDialog(props: {
  readonly query: string;
  /** Null until something is typed and answered. */
  readonly found: readonly ChatSummary[] | null;
  readonly recent: readonly ChatSummary[];
  readonly onSearch: (query: string) => void;
  readonly onOpen: (chatId: string) => void;
  readonly onNewChat: () => void;
  readonly onClose: () => void;
}) {
  const [at, setAt] = useState(0);
  const chats = props.found ?? props.recent.slice(0, SHOWN);
  const rows = [
    ...chats.map((chat) => ({
      id: chat.chatId,
      label: chat.title,
      icon: "chats" as const,
      run: () => {
        props.onOpen(chat.chatId);
      },
    })),
    {
      id: "new",
      label: "New chat",
      icon: "plus" as const,
      run: props.onNewChat,
    },
  ];
  const chosen = Math.min(at, rows.length - 1);
  const run = (act: () => void) => {
    props.onClose();
    act();
  };

  return (
    <div
      className={dialog["backdrop"]}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) props.onClose();
      }}
      onKeyDown={(event) => {
        const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
        if (step !== undefined) {
          event.preventDefault();
          setAt((chosen + step + rows.length) % rows.length);
        } else if (event.key === "Escape") {
          event.stopPropagation();
          props.onClose();
        } else if (
          event.key === "Enter" &&
          event.target instanceof HTMLInputElement
        ) {
          const row = rows[chosen];
          if (row !== undefined) run(row.run);
        }
      }}
    >
      <div
        className={styles["panel"]}
        role="dialog"
        aria-modal="true"
        aria-label="Search"
      >
        <div className={styles["input"]}>
          <input
            type="search"
            role="combobox"
            aria-expanded="true"
            aria-label="Search chats"
            aria-controls="search-rows"
            aria-activedescendant={`search-${rows[chosen]?.id ?? "new"}`}
            placeholder="Search"
            autoFocus
            maxLength={200}
            value={props.query}
            onChange={(event) => {
              setAt(0);
              props.onSearch(event.target.value);
            }}
          />
          <button
            type="button"
            aria-label="Close search"
            onClick={props.onClose}
          >
            <Icon name="close" />
          </button>
        </div>
        <div
          className={styles["rows"]}
          id="search-rows"
          role="listbox"
          aria-label="Results"
        >
          <p className={styles["label"]}>
            {props.found === null ? "Recents" : "Chats"}
          </p>
          {props.found?.length === 0 && (
            <p className={styles["none"]}>No chats found</p>
          )}
          {rows.map((row, index) => (
            <div key={row.id} role="presentation">
              {row.id === "new" && <p className={styles["label"]}>Actions</p>}
              <button
                type="button"
                role="option"
                aria-selected={index === chosen}
                id={`search-${row.id}`}
                className={styles[index === chosen ? "chosen" : "result"]}
                onMouseEnter={() => {
                  setAt(index);
                }}
                onClick={() => {
                  run(row.run);
                }}
              >
                <Icon name={row.icon} />
                <span>{row.label}</span>
              </button>
            </div>
          ))}
        </div>
        <p className={styles["keys"]}>
          <span>
            Close<kbd>Esc</kbd>
          </span>
          <span>
            Choose<kbd>↑↓</kbd>
          </span>
          <span>
            Open<kbd>Enter</kbd>
          </span>
        </p>
      </div>
    </div>
  );
}
