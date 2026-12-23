import { useState } from "react";
import type { ChatFlag, ChatSummary } from "../../../shared/ipc";
import type { Place } from "../../stores/navigation";
import { Icon } from "../../ui/icons";
import { Menu } from "../../ui/Menu";
import { ChatRow, type Activity } from "./ChatRow";
import { DeleteDialog } from "./DeleteDialog";
import { TopBar, type TopBarProps } from "./TopBar";
import styles from "./sidebar.module.css";

export function Sidebar(
  props: TopBarProps & {
    readonly chats: readonly ChatSummary[];
    readonly page: Place["page"];
    readonly onShowProjects: () => void;
    readonly onShowPlugins: () => void;
    readonly onShowScheduled: () => void;
    readonly shownChatId: string | null;
    readonly activity: Readonly<Record<string, Activity>>;
    readonly onOpen: (chatId: string) => void;
    readonly onRename: (chatId: string, title: string) => void;
    readonly onDelete: (chatIds: readonly string[]) => void;
    readonly onFlag: (
      chatIds: readonly string[],
      flag: ChatFlag,
      value: boolean,
    ) => void;
    readonly onShowChats: () => void;
  },
) {
  const [doomed, setDoomed] = useState<readonly ChatSummary[]>([]);
  const [folded, setFolded] = useState<readonly string[]>([]);
  const listed = props.chats.filter((chat) => !chat.isArchived);
  const sections = [
    { label: "Pinned", chats: listed.filter((chat) => chat.isPinned) },
    { label: "Recents", chats: listed.filter((chat) => !chat.isPinned) },
  ].filter((section) => section.chats.length > 0);
  const isNew = props.page === "chat" && props.shownChatId === null;

  return (
    <nav className={styles["sidebar"]} aria-label="Chats">
      <div className={styles["top"]}>
        <TopBar {...props} isOpen />
      </div>
      <button
        type="button"
        className={styles[isNew ? "selected" : "row"]}
        onClick={props.onNewChat}
      >
        <Icon name="plus" />
        New
      </button>
      <button
        type="button"
        className={styles["row"]}
        title="Search (Ctrl+K)"
        onClick={props.onSearch}
      >
        <Icon name="search" />
        Search
      </button>
      <button
        type="button"
        className={
          styles[props.page.startsWith("project") ? "selected" : "row"]
        }
        onClick={props.onShowProjects}
      >
        <Icon name="project" />
        Projects
      </button>
      <button
        type="button"
        className={styles[props.page === "scheduled" ? "selected" : "row"]}
        onClick={props.onShowScheduled}
      >
        <Icon name="clock" />
        Scheduled
      </button>
      <button
        type="button"
        className={styles[props.page === "plugins" ? "selected" : "row"]}
        onClick={props.onShowPlugins}
      >
        <Icon name="plug" />
        Plugins
      </button>
      <div className={styles["list"]} data-scroll>
        {sections.map(({ label, chats }) => {
          const isOpen = !folded.includes(label);
          return (
            <section key={label}>
              <h2 className={styles["label"]}>
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => {
                    setFolded(
                      isOpen
                        ? [...folded, label]
                        : folded.filter((each) => each !== label),
                    );
                  }}
                >
                  {label}
                  <Icon name="chevronDown" />
                </button>
              </h2>
              {isOpen &&
                chats.map((chat) => (
                  <ChatRow
                    key={chat.chatId}
                    chat={chat}
                    isShown={
                      props.page === "chat" && chat.chatId === props.shownChatId
                    }
                    activity={props.activity[chat.chatId]}
                    onOpen={() => {
                      props.onOpen(chat.chatId);
                    }}
                    onRename={(title) => {
                      props.onRename(chat.chatId, title);
                    }}
                    onDelete={() => {
                      setDoomed([chat]);
                    }}
                    onFlag={(flag, value) => {
                      props.onFlag([chat.chatId], flag, value);
                    }}
                  />
                ))}
            </section>
          );
        })}
        {listed.length === 0 && (
          <p className={styles["hint"]}>Chats you start will show up here</p>
        )}
        {props.chats.length > 0 && (
          <button
            type="button"
            className={styles[props.page === "chats" ? "allShown" : "all"]}
            onClick={props.onShowChats}
          >
            View all
          </button>
        )}
      </div>
      <div className={styles["footer"]}>
        <Menu
          label="Claude Code App"
          opens="up"
          button={
            <>
              Claude Code App
              <Icon name="chevronDown" />
            </>
          }
          items={[
            {
              id: "settings",
              label: "Settings",
              isAction: true,
              onSelect: props.onSettings,
            },
            {
              id: "data",
              label: "Open data folder",
              isAction: true,
              onSelect: props.onOpenData,
            },
          ]}
        />
      </div>
      <DeleteDialog
        chats={doomed}
        onDelete={props.onDelete}
        onClose={() => {
          setDoomed([]);
        }}
      />
    </nav>
  );
}
