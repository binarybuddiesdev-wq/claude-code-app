import { useState } from "react";
import type { ChatFlag, ChatSummary } from "../../../shared/ipc";
import type { Section } from "../../../shared/sections";
import type { Place } from "../../stores/navigation";
import { Icon } from "../../ui/icons";
import { arrange, type Group } from "./arrange";
import type { ProjectName } from "./chat-menu";
import { ChatRow, type Activity } from "./ChatRow";
import { Heading, type SectionActions } from "./Heading";
import { ListFilter } from "./ListFilter";
import { loadView, saveView } from "./view-cache";
import { DeleteDialog } from "./DeleteDialog";
import { SectionDialog } from "./SectionDialog";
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
      readonly sections: readonly Section[];
      readonly sectionActions: SectionActions;
    },
) {
  const [doomed, setDoomed] = useState<readonly ChatSummary[]>([]);
  const [folded, setFolded] = useState<readonly string[]>([]);
  const [view, setView] = useState(loadView);
  /** A section is being named, for this chat or for none. */
  const [naming, setNaming] = useState<{ chatId: string | null } | null>(null);
  const groups = arrange(
    props.chats,
    view,
    props.projects,
    props.sections,
    new Date(),
  );
  // The filter stays reachable when it leaves nothing to list.
  const listed: readonly Group[] =
    groups.length > 0
      ? groups
      : [{ id: "recents", label: "Recents", chats: [] }];
  const firstUnpinned = listed.findIndex(
    (each) => each.id !== "pinned" && each.section === undefined,
  );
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
        {listed.map(({ id, label, chats, section, note }, index) => {
          const isOpen = !folded.includes(id);
          return (
            <section key={id}>
              <Heading
                label={label}
                isOpen={isOpen}
                onToggle={() => {
                  setFolded(
                    isOpen
                      ? [...folded, id]
                      : folded.filter((each) => each !== id),
                  );
                }}
                own={section}
                sections={props.sections}
                actions={props.sectionActions}
                held={
                  props.chats.filter((chat) => chat.sectionId === id).length
                }
              >
                {index === filterAt && (
                  <ListFilter
                    view={view}
                    onChange={(next) => {
                      setView(next);
                      saveView(next);
                    }}
                    onNewSection={() => {
                      setNaming({ chatId: null });
                    }}
                  />
                )}
              </Heading>
              {isOpen && note !== undefined && (
                <p className={styles["note"]}>{note}</p>
              )}
              {isOpen &&
                chats.map((chat) => (
                  <ChatRow
                    key={chat.chatId}
                    chat={chat}
                    projects={props.projects}
                    onMove={(projectId) => {
                      props.onMove(chat.chatId, projectId);
                    }}
                    sections={props.sections}
                    onSection={(sectionId) => {
                      props.sectionActions.put(chat.chatId, sectionId);
                    }}
                    onNewSection={() => {
                      setNaming({ chatId: chat.chatId });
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
        {groups.length === 0 && (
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
      {naming !== null && (
        <SectionDialog
          sections={props.sections}
          onCreate={(name) => {
            props.sectionActions.create(name, naming.chatId);
          }}
          onClose={() => {
            setNaming(null);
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
    </nav>
  );
}
