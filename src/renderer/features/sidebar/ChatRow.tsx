import { useState } from "react";
import type { ChatFlag, ChatSummary } from "../../../shared/ipc";
import type { Section } from "../../../shared/sections";
import { Menu } from "../../ui/Menu";
import { chatMenu, type ProjectName } from "./chat-menu";
import { RenameInput } from "./RenameInput";
import styles from "./sidebar.module.css";

export type Activity = "busy" | "waiting";

const MARKS = { busy: "Replying", waiting: "Waiting for approval" } as const;

const dayOf = (iso: string) =>
  new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" }).format(
    new Date(iso),
  );

export function ChatRow(props: {
  readonly chat: ChatSummary;
  readonly isShown: boolean;
  readonly activity: Activity | undefined;
  readonly onOpen: () => void;
  readonly projects: readonly ProjectName[];
  readonly onMove: (projectId: string | null) => void;
  readonly sections: readonly Section[];
  readonly onSection: (sectionId: string | null) => void;
  readonly onNewSection: () => void;
  readonly onRename: (title: string) => void;
  readonly onDelete: () => void;
  readonly onFlag: (flag: ChatFlag, value: boolean) => void;
  readonly onLink: (action: "copyLink" | "openWindow" | "export") => void;
}) {
  const { chat, activity } = props;
  const [isRenaming, setRenaming] = useState(false);
  /** Where the card with the date is shown while pointed at. */
  const [card, setCard] = useState<{ top: number; left: number } | null>(null);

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
    <div
      className={styles[props.isShown ? "selectedChat" : "chat"]}
      onMouseEnter={(event) => {
        const box = event.currentTarget.getBoundingClientRect();
        setCard({ top: box.top, left: box.right + 16 });
      }}
      onMouseLeave={() => {
        setCard(null);
      }}
      onMouseDown={() => {
        setCard(null);
      }}
    >
      <button
        type="button"
        className={styles["open"]}
        aria-current={props.isShown ? "page" : undefined}
        onClick={props.onOpen}
      >
        {chat.title}
      </button>
      {card !== null && (
        <div className={styles["card"]} style={card} aria-hidden="true">
          {chat.title}
          <small>{dayOf(chat.updatedAt)}</small>
        </div>
      )}
      {chat.isUnread && activity === undefined && (
        <span className={styles["unread"]} role="img" aria-label="Unread" />
      )}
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
          isFloating
          {...chatMenu(chat, props.projects, props.sections, {
            rename: () => {
              setRenaming(true);
            },
            remove: props.onDelete,
            flag: props.onFlag,
            move: props.onMove,
            section: props.onSection,
            newSection: props.onNewSection,
            link: props.onLink,
          })}
        />
      </div>
    </div>
  );
}
