import { useEffect, Suspense, useState } from "react";
import { TrustDialog } from "../features/folders/TrustDialog";
import { ERROR_MESSAGES } from "../features/health/error-messages";
import { HealthScreen } from "../features/health/HealthScreen";
import { ImportDialog } from "../features/import/ImportDialog";
import { UpdateDialog } from "../features/updates/UpdateDialog";
import { IncognitoButton } from "../features/chat/IncognitoButton";
import { OutputsButton } from "../features/chat/OutputsButton";
import { ChatTitle } from "../features/chat/ChatTitle";
import { ChatsPage } from "../features/chats/ChatsPage";
import { ProjectPage } from "../features/projects/ProjectPage";
import { ProjectsPage } from "../features/projects/ProjectsPage";
import { SearchDialog } from "../features/search/SearchDialog";
import { TopBar } from "../features/sidebar/TopBar";
import { LazySettings } from "../features/settings/lazy-settings";
import { Sidebar } from "../features/sidebar/Sidebar";
import { Shortcuts } from "./Shortcuts";
import type { AppStore } from "../stores/app-store";
import { useSelector } from "../stores/create-store";
import { applyCodeThemes, DARK_THEMES, LIGHT_THEMES } from "../ui/code-themes";
import styles from "./app.module.css";
import { LazyPlugins, LazyScheduled } from "./lazy-pages";
import { handleSingleKey } from "./single-key";
import { ChatScreen } from "./ChatScreen";
import { ErrorBoundary } from "./ErrorBoundary";
import { useSidebar } from "./use-sidebar";

const POPUP_MS = 8000;

export function App({ store }: { readonly store: AppStore }) {
  const health = useSelector(store, (state) => state.health);
  const isWarningDismissed = useSelector(
    store,
    (state) => state.isWarningDismissed,
  );
  const folder = useSelector(store, (state) => state.folder);
  const pendingTrust = useSelector(store, (state) => state.pendingTrust);
  const chatId = useSelector(store, (state) => state.chatId);
  const chats = useSelector(store, (state) => state.chats);
  const found = useSelector(store, (state) => state.found);
  const query = useSelector(store, (state) => state.query);
  const trail = useSelector(store, (state) => state.trail);
  const place = trail.places[trail.at];
  const page = place?.page ?? "chat";
  const tasks = useSelector(store, (state) => state.tasks);
  const projects = useSelector(store, (state) => state.projects);
  const sections = useSelector(store, (state) => state.sections);
  const shownProject =
    place?.page === "project"
      ? projects.find((each) => each.projectId === place.projectId)
      : undefined;
  const isSearchOpen = query !== null;
  const activity = useSelector(store, (state) => state.activity);
  const chatTitle = useSelector(store, (state) => {
    const saved = state.chats.find((chat) => chat.chatId === state.chatId);
    if (saved !== undefined) return saved.title;
    const first = state.chat.items[0];
    // F8: the first 50 characters of the first message.
    return first?.kind === "user" ? first.text.slice(0, 50) : null;
  });
  const savedChat = chats.find((chat) => chat.chatId === chatId);
  const isSettingsOpen = useSelector(store, (state) => state.isSettingsOpen);
  const isImportOpen = useSelector(store, (state) => state.isImportOpen);
  const isUpdateOpen = useSelector(store, (state) => state.isUpdateOpen);
  const version = useSelector(store, (state) => state.appVersion);
  const pageError = useSelector(store, (state) => state.pageError);
  const preferences = useSelector(store, (state) => state.preferences);
  const usage = useSelector(store, (state) => state.usage);
  const account = useSelector(store, (state) => state.account);
  const sidebar = useSidebar();
  const [isListingKeys, setListingKeys] = useState(false);
  const isChatWindow = useSelector(store, (state) => state.isChatWindow);
  const toggleSidebar = sidebar.toggle;
  // A new chat gets a fresh boundary and composer.
  const chatKey = useSelector(store, (state) => state.chatId ?? "new");
  const isIncognito = useSelector(store, (state) => state.isIncognito);

  useEffect(() => {
    const root = document.documentElement;
    root.dataset["chatFont"] = preferences.chatFont;
    root.dataset["width"] = preferences.transcriptWidth;
    root.dataset["motion"] = preferences.motion;
    root.style.setProperty("--code-size", `${preferences.codeFontSize}px`);
    root.dataset["uiFont"] = preferences.interfaceFont;
    root.dataset["contrast"] = preferences.contrast;
    root.dataset["virtualize"] = preferences.isVirtualized ? "on" : "off";
    if (preferences.codeFont === "") root.style.removeProperty("--font-mono");
    else {
      root.style.setProperty(
        "--font-mono",
        `"${preferences.codeFont}", Consolas, monospace`,
      );
    }
    applyCodeThemes(
      root.style,
      LIGHT_THEMES[preferences.codeThemeLight],
      DARK_THEMES[preferences.codeThemeDark],
    );
  }, [preferences]);

  const shownTitle = page === "chat" ? chatTitle : null;
  // A chat's own window is told apart in the taskbar.
  useEffect(() => {
    document.title =
      isChatWindow && shownTitle !== null
        ? `${shownTitle} - Claude Code App`
        : "Claude Code App";
  }, [isChatWindow, shownTitle]);

  // An error popup goes by itself unless the user wants it to stay.
  useEffect(() => {
    if (pageError === null || preferences.popups !== "auto") return;
    const timer = setTimeout(store.dismissError, POPUP_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [store, pageError, preferences.popups]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (store.getState().pendingTrust !== null) return;
      if (store.getState().preferences.isUsingSingleKeys) {
        handleSingleKey(event);
      }
      // Only where the reply can be seen, and not out from under a dialog.
      const { trail } = store.getState();
      const isOnChat = trail.places[trail.at]?.page === "chat";
      const isAsking = document.querySelector("[aria-modal]") !== null;
      if (event.key === "Escape" && isOnChat && !isAsking) void store.stop();
      if (event.ctrlKey && event.key.toLowerCase() === "b") {
        event.preventDefault();
        toggleSidebar();
      }
      if (event.ctrlKey && event.key.toLowerCase() === "n") {
        event.preventDefault();
        void store.newChat();
      }
      if (event.ctrlKey && event.key === ",") {
        event.preventDefault();
        store.showSettings(true);
      }
      if (event.ctrlKey && event.key.toLowerCase() === "k") {
        event.preventDefault();
        store.search(store.getState().query ?? "");
      }
      if (event.ctrlKey && event.key.toLowerCase() === "u") {
        event.preventDefault();
        store.pickAttachments();
      }
      if (event.altKey && event.key === "ArrowLeft") store.back();
      if (event.altKey && event.key === "ArrowRight") store.forward();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
    };
  }, [store, toggleSidebar]);

  if (health.kind === "checking") {
    return (
      <main className={styles["center"]}>
        <div className={styles["drag"]} />
        Checking Claude Code…
      </main>
    );
  }
  if (health.kind === "failed") {
    return (
      <HealthScreen code={health.code} onRetry={() => void store.start()} />
    );
  }
  const newChat = () => void store.newChat();
  const top = {
    canBack: trail.at > 0,
    canForward: trail.at < trail.places.length - 1,
    onBack: store.back,
    onForward: store.forward,
    onToggle: toggleSidebar,
    onNewChat: newChat,
    onSearch: () => {
      store.search("");
    },
    onSettings: () => {
      store.showSettings(true);
    },
    onOpenData: store.openDataFolder,
    onCheckUpdates: () => {
      store.showUpdates(true);
    },
  };
  return (
    <ErrorBoundary>
      <Shortcuts
        store={store}
        isListed={isListingKeys}
        onList={setListingKeys}
      />
      <div
        className={styles["shell"]}
        inert={
          pendingTrust !== null ||
          isSettingsOpen ||
          isSearchOpen ||
          isImportOpen ||
          isUpdateOpen ||
          isListingKeys
        }
      >
        {sidebar.isOpen && !isChatWindow && (
          <Sidebar
            {...top}
            name={preferences.fullName || preferences.name}
            email={account?.email ?? null}
            replyLanguage={preferences.replyLanguage}
            onReplyLanguage={(replyLanguage) => {
              store.setPreferences({ replyLanguage });
            }}
            onOpenLink={store.openLink}
            usage={usage}
            onLoadUsage={() => {
              store.loadUsage();
              store.loadAccount();
            }}
            chats={chats}
            projects={projects}
            onMove={store.setProject}
            sections={sections}
            sectionActions={store.sections}
            page={page}
            activity={activity}
            shownChatId={chatId}
            onOpen={store.openChat}
            onRename={store.renameChat}
            onDelete={store.deleteChats}
            onFlag={store.setFlag}
            onLink={store.linkChat}
            onShowChats={store.showChats}
            onShowProjects={store.showProjects}
            onShowPlugins={store.showPlugins}
            onShowScheduled={store.showScheduled}
            hiddenPages={preferences.hiddenPages}
            onHidePages={(hiddenPages) => {
              store.setPreferences({ hiddenPages });
            }}
          />
        )}
        <div className={styles["main"]}>
          <header
            className={styles[shownTitle === null ? "header" : "openHeader"]}
          >
            {!sidebar.isOpen && !isChatWindow && (
              <TopBar {...top} isOpen={false} />
            )}
            {shownTitle !== null &&
              (savedChat === undefined ? (
                <strong className={styles["title"]}>{shownTitle}</strong>
              ) : (
                <ChatTitle
                  key={savedChat.chatId}
                  chat={savedChat}
                  onRename={store.renameChat}
                  onDelete={store.deleteChats}
                  onFlag={store.setFlag}
                  onLink={store.linkChat}
                  projects={projects}
                  onMove={store.setProject}
                  sections={sections}
                  sectionActions={store.sections}
                />
              ))}
            {shownTitle !== null && folder !== null && (
              <span className={styles["folder"]} title={folder.path}>
                {folder.name}
              </span>
            )}
            {page === "chat" &&
              !isChatWindow &&
              (isIncognito || chatKey === "new") && (
                <IncognitoButton
                  isOn={isIncognito}
                  onToggle={store.toggleIncognito}
                />
              )}
            {shownTitle !== null && (
              <OutputsButton onToggle={store.toggleOutputs} />
            )}
          </header>
          {health.isOutdated && !isWarningDismissed && (
            <div className={styles["warning"]} role="status">
              Claude Code {health.version} is older than the version this app
              was tested with.
              <button type="button" onClick={store.dismissWarning}>
                Dismiss
              </button>
            </div>
          )}
          {page === "chats" ? (
            <ChatsPage
              chats={chats}
              onOpen={store.openChat}
              onNewChat={newChat}
              onSearch={top.onSearch}
              onDelete={store.deleteChats}
              onFlag={store.setFlag}
            />
          ) : shownProject !== undefined ? (
            <ProjectPage
              key={shownProject.projectId}
              project={shownProject}
              chats={chats}
              onOpenChat={store.openChat}
              onNewChat={store.newProjectChat}
              folders={store.folders}
              onSave={store.saveProject}
              onDelete={store.deleteProject}
            />
          ) : page === "scheduled" ? (
            <Suspense fallback={null}>
              <LazyScheduled
                tasks={tasks}
                folders={store.folders}
                onSave={store.saveSchedule}
                onRun={store.runSchedule}
                onDelete={store.deleteSchedule}
              />
            </Suspense>
          ) : page === "plugins" ? (
            <Suspense fallback={null}>
              <LazyPlugins store={store.plugins} skills={store.skills} />
            </Suspense>
          ) : page !== "chat" ? (
            <ProjectsPage
              projects={projects}
              onOpen={store.showProject}
              folders={store.folders}
              onSave={store.saveProject}
            />
          ) : (
            <ErrorBoundary key={chatKey === "new" ? "new" : "open"}>
              <ChatScreen store={store} />
            </ErrorBoundary>
          )}
        </div>
      </div>
      {query !== null && (
        <SearchDialog
          query={query}
          found={found}
          recent={chats}
          onSearch={store.search}
          onOpen={store.openChat}
          onNewChat={newChat}
          onClose={() => {
            store.search(null);
          }}
        />
      )}
      {pageError !== null && (
        <div className={styles["toast"]} role="alert">
          {ERROR_MESSAGES[pageError]}
          <button type="button" onClick={store.dismissError}>
            Dismiss
          </button>
        </div>
      )}
      {isSettingsOpen && (
        <Suspense fallback={null}>
          <LazySettings
            store={store}
            plugins={store.plugins}
            onFindPlugins={() => {
              store.showSettings(false);
              store.showPlugins();
            }}
            onClose={() => {
              store.showSettings(false);
            }}
          />
        </Suspense>
      )}
      {isUpdateOpen && (
        <UpdateDialog
          updates={store.updates}
          version={version}
          onClose={() => {
            store.showUpdates(false);
          }}
        />
      )}
      {isImportOpen && (
        <ImportDialog
          sessions={store.sessions}
          onClose={() => {
            store.showImport(false);
          }}
        />
      )}
      {pendingTrust !== null && (
        <TrustDialog
          path={pendingTrust.path}
          onTrust={() => void store.confirmTrust()}
          onCancel={store.declineTrust}
        />
      )}
    </ErrorBoundary>
  );
}
