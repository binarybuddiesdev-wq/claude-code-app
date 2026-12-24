import { useEffect, useState } from "react";
import {
  SECTION_NAME_LENGTH,
  sectionNameProblem,
  type Section,
} from "../../../shared/sections";
import { keepFocusInside } from "../../ui/Dialog";
import dialog from "../../ui/dialog.module.css";
import styles from "./sidebar.module.css";

/** F32: asks what a new section is called. */
export function SectionDialog(props: {
  readonly sections: readonly Section[];
  readonly onCreate: (name: string) => void;
  readonly onClose: () => void;
}) {
  const [text, setText] = useState("");
  // Read before the box takes the focus, which goes back there at the end.
  const [opener] = useState(() => document.activeElement);
  useEffect(
    () => () => {
      if (opener instanceof HTMLElement) opener.focus();
    },
    [opener],
  );
  const name = text.trim();
  const problem = sectionNameProblem(name, null, props.sections);
  return (
    <div
      className={dialog["backdrop"]}
      onKeyDown={(event) => {
        keepFocusInside(event);
        if (event.key !== "Escape") return;
        // Escape also stops a reply; with a dialog open it must not.
        event.stopPropagation();
        props.onClose();
      }}
    >
      <form
        className={dialog["dialog"]}
        role="dialog"
        aria-modal="true"
        aria-labelledby="section-title"
        onSubmit={(event) => {
          event.preventDefault();
          if (name === "" || problem !== undefined) return;
          props.onCreate(name);
          props.onClose();
        }}
      >
        <h2 id="section-title">New section</h2>
        <input
          className={styles["sectionName"]}
          aria-label="Section name"
          aria-invalid={problem !== undefined}
          autoFocus
          maxLength={SECTION_NAME_LENGTH}
          value={text}
          onChange={(event) => {
            setText(event.target.value);
          }}
        />
        <p className={styles["problem"]} role="alert">
          {problem}
        </p>
        <div className={dialog["actions"]}>
          <button type="button" onClick={props.onClose}>
            Cancel
          </button>
          <button type="submit" disabled={name === "" || problem !== undefined}>
            Create
          </button>
        </div>
      </form>
    </div>
  );
}
