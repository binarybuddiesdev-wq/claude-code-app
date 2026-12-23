import { useState } from "react";
import type { AppStore } from "../../stores/app-store";
import dialog from "../../ui/dialog.module.css";
import { keepFocusInside } from "../../ui/Dialog";
import {
  Appearance,
  ClaudeCode,
  Data,
  General,
  Models,
  Shortcuts,
} from "./sections";
import styles from "./settings.module.css";

const SECTIONS = [
  { id: "general", label: "General", Content: General },
  { id: "appearance", label: "Appearance", Content: Appearance },
  { id: "models", label: "Models", Content: Models },
  { id: "claude", label: "Claude Code", Content: ClaudeCode },
  { id: "shortcuts", label: "Shortcuts", Content: Shortcuts },
  { id: "data", label: "Data", Content: Data },
] as const;

/** F13. */
export function SettingsDialog(props: {
  readonly store: AppStore;
  readonly onClose: () => void;
}) {
  const [at, setAt] = useState<(typeof SECTIONS)[number]["id"]>("general");
  const shown = SECTIONS.find((each) => each.id === at) ?? SECTIONS[0];
  return (
    <div
      className={dialog["backdrop"]}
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
      >
        <nav className={styles["nav"]} aria-label="Settings sections">
          <h2>Settings</h2>
          {SECTIONS.map((section) => (
            <button
              key={section.id}
              type="button"
              aria-current={section.id === at ? "page" : undefined}
              autoFocus={section.id === "general"}
              onClick={() => {
                setAt(section.id);
              }}
            >
              {section.label}
            </button>
          ))}
        </nav>
        <section className={styles["content"]} aria-labelledby="section-title">
          <header>
            <h3 id="section-title">{shown.label}</h3>
            <button type="button" onClick={props.onClose}>
              Done
            </button>
          </header>
          <shown.Content store={props.store} />
        </section>
      </div>
    </div>
  );
}
