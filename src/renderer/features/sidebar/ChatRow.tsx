import { useState } from "react";
import type { ChatFlag, ChatSummary } from "../../../shared/ipc";
import { Menu } from "../../ui/Menu";
import styles from "./sidebar.module.css";

export type Activity = "busy" | "waiting";

const MARKS = { busy: "Replying", waiting: "Waiting for approval" } as const;

export function ChatRow(props: {
  readonly chat: ChatSummary;
  readonly isShown: boolean;
  readonly activity: Activity | undefined;
  readonly onOpen: () => void;
  readonly onRename: (title: string) => void;
  readonly onDelete: () => void;
  readonly onFlag: (flag: ChatFlag, value: boolean) => void;
}) {
  const { chat, activity } = props;
  /** The new name while renaming, else null. */
  const [name, setName] = useState<string | null>(null);

  const finish = () => {
    const title = name?.trim() ?? "";
    setName(null);
    if (title !== "" && title !== chat.title) props.onRename(title);
  };

  if (name !== null) {
    return (
      <input
        className={styles["rename"]}
        aria-label="Chat name"
        maxLength={200}
        autoFocus
        value={name}
        onFocus={(event) => {
          event.target.select();
        }}
        onChange={(event) => {
          setName(event.target.value);
        }}
        onBlur={() => {
          setName(null);
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") finish();
          if (event.key === "Escape") {
            event.stopPropagation();
            setName(null);
          }
        }}
      />
    );
  }
  return (
    <div className={styles[props.isShown ? "selectedChat" : "chat"]}>
      <button
        type="button"
        className={styles["open"]}
        title={chat.title}
        aria-current={props.isShown ? "page" : undefined}
        onClick={props.onOpen}
      >
        {chat.title}
      </button>
      {activity !== undefined && (
        <span
          className={styles[activity]}
          role="img"
          aria-label={MARKS[activity]}
        />
      )}
      <div className={styles["options"]}>
        <Menu
          label={`Options for ${chat.title}`}
          buttonLabel={`Options for ${chat.title}`}
          button="⋯"
          align="end"
          items={[
            {
              id: "pin",
              label: chat.isPinned ? "Unpin" : "Pin",
              isAction: true,
              onSelect: () => {
                props.onFlag("isPinned", !chat.isPinned);
              },
            },
            {
              id: "rename",
              label: "Rename",
              isAction: true,
              onSelect: () => {
                setName(chat.title);
              },
            },
            {
              id: "archive",
              label: "Archive",
              isAction: true,
              onSelect: () => {
                props.onFlag("isArchived", true);
              },
            },
            {
              id: "delete",
              label: "Delete",
              isAction: true,
              onSelect: props.onDelete,
            },
          ]}
        />
      </div>
    </div>
  );
}
