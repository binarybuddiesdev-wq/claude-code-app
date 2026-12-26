import { Icon } from "../../ui/icons";
import { Menu } from "../../ui/Menu";
import styles from "./top-bar.module.css";

export interface TopBarProps {
  readonly canBack: boolean;
  readonly canForward: boolean;
  readonly onBack: () => void;
  readonly onForward: () => void;
  readonly onToggle: () => void;
  readonly onNewChat: () => void;
  readonly onSearch: () => void;
  readonly onSettings: () => void;
  readonly onOpenData: () => void;
  readonly onCheckUpdates: () => void;
}

/** F14: the same four controls, in the sidebar or in the header when it is closed. */
export function TopBar(props: TopBarProps & { readonly isOpen: boolean }) {
  const toggle = props.isOpen ? "Close sidebar" : "Open sidebar";
  const action = (id: string, label: string, onSelect: () => void) => ({
    id,
    label,
    isAction: true,
    onSelect,
  });
  return (
    <div className={styles["bar"]}>
      <Menu
        label="App menu"
        buttonLabel="App menu"
        button={<Icon name="menu" />}
        items={[
          action("new", "New chat (Ctrl+N)", props.onNewChat),
          action("search", "Search (Ctrl+K)", props.onSearch),
          action("settings", "Settings (Ctrl+,)", props.onSettings),
          action("updates", "Check for updates", props.onCheckUpdates),
          action("data", "Open data folder", props.onOpenData),
        ]}
      />
      <button
        type="button"
        aria-label={toggle}
        title={`${toggle} (Ctrl+B)`}
        onClick={props.onToggle}
      >
        <Icon name="sidebar" />
      </button>
      <button
        type="button"
        aria-label="Back"
        title="Back (Alt+Left)"
        disabled={!props.canBack}
        onClick={props.onBack}
      >
        <Icon name="back" />
      </button>
      <button
        type="button"
        aria-label="Forward"
        title="Forward (Alt+Right)"
        disabled={!props.canForward}
        onClick={props.onForward}
      >
        <Icon name="forward" />
      </button>
    </div>
  );
}
