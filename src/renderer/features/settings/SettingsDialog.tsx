import { AccountSection } from "./account-section";
import { useEffect, useRef, useState } from "react";
import type { AppStore } from "../../stores/app-store";
import type { PluginStore } from "../../stores/plugin-store";
import dialog from "../../ui/dialog.module.css";
import { keepFocusInside } from "../../ui/Dialog";
import { Icon } from "../../ui/icons";
import { PluginsSection } from "./plugins-section";
import {
  Appearance,
  Code,
  DesktopApp,
  Notifications,
  Privacy,
  YourClaude,
} from "./sections";
import styles from "./settings.module.css";
import { UsageSection } from "./usage";

/** In the desktop app's order; a divider goes between groups. */
const GROUPS = [
  [
    { id: "account", label: "Account", icon: "user", words: "name greet" },
    { id: "usage", label: "Usage", icon: "gauge", words: "limit plan week" },
  ],
  [
    {
      id: "appearance",
      label: "Appearance",
      icon: "palette",
      words: "theme font zoom width motion scroll code",
    },
    {
      id: "claude",
      label: "Your Claude",
      icon: "sparkle",
      words: "instructions",
    },
    {
      id: "notifications",
      label: "Notifications",
      icon: "bell",
      words: "responses permission",
    },
    { id: "privacy", label: "Privacy", icon: "shield", words: "data delete" },
  ],
  [
    {
      id: "plugins",
      label: "Plugins",
      icon: "plug",
      words: "connectors skills",
    },
    {
      id: "code",
      label: "Code",
      icon: "code",
      words: "model mode send version",
    },
  ],
  [
    {
      id: "desktop",
      label: "Desktop app",
      icon: "monitor",
      words: "startup awake shortcuts version",
    },
  ],
] as const;
type SectionId = (typeof GROUPS)[number][number]["id"];

/** F13. */
export function SettingsDialog(props: {
  readonly store: AppStore;
  readonly plugins: PluginStore;
  readonly onFindPlugins: () => void;
  readonly onClose: () => void;
}) {
  const { store } = props;
  const [at, setAt] = useState<SectionId>("usage");
  const [search, setSearch] = useState("");
  const panel = useRef<HTMLDivElement>(null);
  // Keys start here, with no control ringed before the user moves.
  useEffect(() => {
    panel.current?.focus();
  }, []);
  /** For a button that goes away: keys left on it would reach nothing. */
  const focusPanel = () => {
    panel.current?.focus();
  };
  const goTo = (section: SectionId) => {
    setAt(section);
    focusPanel();
  };
  const wanted = search.trim().toLowerCase();
  const groups = GROUPS.map((group) =>
    group.filter((each) =>
      `${each.label} ${each.words}`.toLowerCase().includes(wanted),
    ),
  );
  const content = {
    account: <AccountSection store={store} />,
    usage: <UsageSection store={store} />,
    appearance: <Appearance store={store} />,
    claude: <YourClaude store={store} />,
    notifications: <Notifications store={store} />,
    privacy: <Privacy store={store} onAnswered={focusPanel} />,
    plugins: (
      <PluginsSection store={props.plugins} onFindMore={props.onFindPlugins} />
    ),
    code: (
      <Code
        store={store}
        onEditInstructions={() => {
          goTo("claude");
        }}
        onOpenAppearance={() => {
          goTo("appearance");
        }}
        onOpenAccount={() => {
          goTo("account");
        }}
      />
    ),
    desktop: <DesktopApp store={store} />,
  }[at];
  return (
    <div
      className={dialog["backdrop"]}
      onClick={(event) => {
        if (event.target === event.currentTarget) props.onClose();
      }}
      onKeyDown={(event) => {
        keepFocusInside(event);
        if (event.key !== "Escape") return;
        // Escape also stops a reply; here it only closes the dialog.
        event.stopPropagation();
        props.onClose();
      }}
    >
      <div
        className={styles["panel"]}
        role="dialog"
        aria-modal="true"
        aria-label="Settings"
        ref={panel}
        tabIndex={-1}
      >
        <header className={styles["top"]}>
          <h2>Settings</h2>
          <button type="button" aria-label="Close" onClick={props.onClose}>
            <Icon name="close" />
          </button>
        </header>
        <nav className={styles["nav"]} aria-label="Settings sections">
          <label className={styles["search"]}>
            <Icon name="search" />
            <input
              type="search"
              aria-label="Search settings"
              placeholder="Search"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
              }}
            />
          </label>
          {groups.map((group, index) => (
            // By position, so filtering never remounts a button and steals focus.
            <div key={index} hidden={group.length === 0}>
              {group.map((section) => (
                <button
                  key={section.id}
                  type="button"
                  aria-current={section.id === at ? "page" : undefined}
                  onClick={() => {
                    setAt(section.id);
                  }}
                >
                  <Icon name={section.icon} />
                  {section.label}
                </button>
              ))}
            </div>
          ))}
        </nav>
        <section
          key={at}
          className={styles["content"]}
          aria-label={GROUPS.flat().find((each) => each.id === at)?.label}
        >
          {content}
        </section>
      </div>
    </div>
  );
}
