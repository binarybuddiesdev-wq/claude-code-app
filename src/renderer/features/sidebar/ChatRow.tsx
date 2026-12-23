import { useState } from "react";
import type { ChatFlag, ChatSummary } from "../../../shared/ipc";
import { Menu } from "../../ui/Menu";
import { chatMenu } from "./chat-menu";
import { RenameInput } from "./RenameInput";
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
  const [isRenaming, setRenaming] = useState(false);

  if (isRenaming) {
    return (
      <RenameInput
        className={styles["rename"]}
        title={chat.title}
        onRename={props.onRename}
        onClose={() => {
          setRenaming(false);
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
          items={chatMenu(chat, {
            rename: () => {
              setRenaming(true);
            },
            remove: props.onDelete,
            flag: props.onFlag,
          })}
        />
      </div>
    </div>
  );
}
