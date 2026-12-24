import { useState } from "react";
import type { ChatFlag, ChatSummary } from "../../../shared/ipc";
import type { Place } from "../../stores/navigation";
import { Icon } from "../../ui/icons";
import { arrange } from "./arrange";
import type { ProjectName } from "./chat-menu";
import { ChatRow, type Activity } from "./ChatRow";
import { ListFilter } from "./ListFilter";
import { loadView, saveView } from "./view-cache";
import { DeleteDialog } from "./DeleteDialog";
import { AccountMenu, type AccountMenuProps } from "./AccountMenu";
import { TopBar, type TopBarProps } from "./TopBar";
import styles from "./sidebar.module.css";

export function Sidebar(
  props: TopBarProps &
    AccountMenuProps & {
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
      readonly onLink: (
        chatId: string,
        action: "copyLink" | "openWindow",
      ) => void;
      readonly onFlag: (
        chatIds: readonly string[],
        flag: ChatFlag,
        value: boolean,
      ) => void;
      readonly onShowChats: () => void;
      readonly projects: readonly ProjectName[];
      readonly onMove: (chatId: string, projectId: string | null) => void;
    },
) {
  const [doomed, setDoomed] = useState<readonly ChatSummary[]>([]);
  const [folded, setFolded] = useState<readonly string[]>([]);
  const [view, setView] = useState(loadView);
  const sections = arrange(props.chats, view, props.projects, new Date());
  // The filter stays reachable when it leaves nothing to list.
  const listed =
    sections.length > 0 ? sections : [{ label: "Recents", chats: [] }];
  const firstUnpinned = listed.findIndex((each) => each.label !== "Pinned");
  const filterAt = firstUnpinned === -1 ? 0 : firstUnpinned;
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
        {listed.map(({ label, chats }, index) => {
          const isOpen = !folded.includes(label);
          return (
            <section key={label}>
              <div className={styles["labelRow"]}>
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
                {index === filterAt && (
                  <ListFilter
                    view={view}
                    onChange={(next) => {
                      setView(next);
                      saveView(next);
                    }}
                  />
                )}
              </div>
              {isOpen &&
                chats.map((chat) => (
                  <ChatRow
                    key={chat.chatId}
                    chat={chat}
                    projects={props.projects}
                    onMove={(projectId) => {
                      props.onMove(chat.chatId, projectId);
                    }}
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
                    onLink={(action) => {
                      props.onLink(chat.chatId, action);
                    }}
                    onFlag={(flag, value) => {
                      props.onFlag([chat.chatId], flag, value);
                    }}
                  />
                ))}
            </section>
          );
        })}
        {sections.length === 0 && (
          <p className={styles["hint"]}>
            {props.chats.length === 0
              ? "Chats you start will show up here"
              : "No chats match"}
          </p>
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
        <AccountMenu account={props} />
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
