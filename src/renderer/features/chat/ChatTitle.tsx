import { useState } from "react";
import type { ChatFlag, ChatSummary } from "../../../shared/ipc";
import type { Section } from "../../../shared/sections";
import { Menu } from "../../ui/Menu";
import { chatMenu, type ProjectName } from "../sidebar/chat-menu";
import { DeleteDialog } from "../sidebar/DeleteDialog";
import type { SectionActions } from "../sidebar/Heading";
import { SectionDialog } from "../sidebar/SectionDialog";
import { RenameInput } from "../sidebar/RenameInput";
import styles from "./chat-title.module.css";

/** F18: the shown chat's name, with what can be done to it. */
export function ChatTitle(props: {
  readonly chat: ChatSummary;
  readonly projects: readonly ProjectName[];
  readonly onMove: (chatId: string, projectId: string | null) => void;
  readonly sections: readonly Section[];
  readonly sectionActions: SectionActions;
  readonly onRename: (chatId: string, title: string) => void;
  readonly onDelete: (chatIds: readonly string[]) => void;
  readonly onLink: (
    chatId: string,
    action: "copyLink" | "openWindow" | "export",
  ) => void;
  readonly onFlag: (
    chatIds: readonly string[],
    flag: ChatFlag,
    value: boolean,
  ) => void;
}) {
  const { chat } = props;
  const [isRenaming, setRenaming] = useState(false);
  const [isNaming, setNaming] = useState(false);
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
            {...chatMenu(chat, props.projects, props.sections, {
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
              section: (sectionId) => {
                props.sectionActions.put(chat.chatId, sectionId);
              },
              newSection: () => {
                setNaming(true);
              },
              link: (action) => {
                props.onLink(chat.chatId, action);
              },
            })}
          />
        </>
      )}
      {isNaming && (
        <SectionDialog
          sections={props.sections}
          onCreate={(name) => {
            props.sectionActions.create(name, chat.chatId);
          }}
          onClose={() => {
            setNaming(false);
          }}
        />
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
