import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import type { Preferences } from "../../../shared/preferences";
import { keepFocusInside } from "../../ui/Dialog";
import { Icon } from "../../ui/icons";
import styles from "./edit-sidebar.module.css";
import { PAGES } from "./pages";

/** One box per page; a change applies at once (F33). */
export function EditSidebarDialog(props: {
  readonly hiddenPages: Preferences["hiddenPages"];
  readonly onChange: (hidden: Preferences["hiddenPages"]) => void;
  readonly onClose: () => void;
}) {
  // Read while rendering, before the dialog takes the focus.
  const [from] = useState(() => document.activeElement);
  useEffect(
    () => () => {
      if (from instanceof HTMLElement) from.focus();
    },
    [from],
  );
  return createPortal(
    <div
      className={styles["backdrop"]}
      onClick={(event) => {
        if (event.target === event.currentTarget) props.onClose();
      }}
      onKeyDown={(event) => {
        keepFocusInside(event);
        if (event.key !== "Escape") return;
        // Escape also stops a reply; with a dialog open it must not.
        event.stopPropagation();
        props.onClose();
      }}
    >
      <div
        className={styles["dialog"]}
        role="dialog"
        aria-modal="true"
        aria-labelledby="edit-sidebar-title"
      >
        <header>
          <h2 id="edit-sidebar-title">Edit sidebar</h2>
          <button type="button" aria-label="Close" onClick={props.onClose}>
            <Icon name="close" />
          </button>
        </header>
        {PAGES.map(({ id, label, icon }, index) => (
          <label key={id}>
            <input
              type="checkbox"
              autoFocus={index === 0}
              checked={!props.hiddenPages.includes(id)}
              onChange={(event) => {
                const rest = props.hiddenPages.filter((each) => each !== id);
                props.onChange(event.target.checked ? rest : [...rest, id]);
              }}
            />
            <Icon name={icon} />
            {label}
          </label>
        ))}
        <button
          type="button"
          className={styles["done"]}
          onClick={props.onClose}
        >
          Done
        </button>
      </div>
    </div>,
    document.body,
  );
}
