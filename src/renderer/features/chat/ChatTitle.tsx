import { useState } from "react";
import type { ChatFlag, ChatSummary } from "../../../shared/ipc";
import { Menu } from "../../ui/Menu";
import { chatMenu, type ProjectName } from "../sidebar/chat-menu";
import { DeleteDialog } from "../sidebar/DeleteDialog";
import { RenameInput } from "../sidebar/RenameInput";
import styles from "./chat-title.module.css";

/** F18: the shown chat's name, with what can be done to it. */
export function ChatTitle(props: {
  readonly chat: ChatSummary;
  readonly projects: readonly ProjectName[];
  readonly onMove: (chatId: string, projectId: string | null) => void;
  readonly onRename: (chatId: string, title: string) => void;
  readonly onDelete: (chatIds: readonly string[]) => void;
  readonly onLink: (chatId: string, action: "copyLink" | "openWindow") => void;
  readonly onFlag: (
    chatIds: readonly string[],
    flag: ChatFlag,
    value: boolean,
  ) => void;
}) {
  const { chat } = props;
  const [isRenaming, setRenaming] = useState(false);
  const [doomed, setDoomed] = useState<readonly ChatSummary[]>([]);
  return (
    <div className={styles["title"]}>
      {isRenaming ? (
        <RenameInput
          className={styles["rename"]}
          title={chat.title}
          onRename={(title) => {
            props.onRename(chat.chatId, title);
          }}
          onClose={() => {
            setRenaming(false);
          }}
        />
      ) : (
        <>
          <strong>{chat.title}</strong>
          <Menu
            label="Chat menu"
            buttonLabel="Chat menu"
            button="⋯"
            {...chatMenu(chat, props.projects, {
              rename: () => {
                setRenaming(true);
              },
              remove: () => {
                setDoomed([chat]);
              },
              flag: (flag, value) => {
                props.onFlag([chat.chatId], flag, value);
              },
              move: (projectId) => {
                props.onMove(chat.chatId, projectId);
              },
              link: (action) => {
                props.onLink(chat.chatId, action);
              },
            })}
          />
        </>
      )}
      <DeleteDialog
        chats={doomed}
        onDelete={props.onDelete}
        onClose={() => {
          setDoomed([]);
        }}
      />
    </div>
  );
}
