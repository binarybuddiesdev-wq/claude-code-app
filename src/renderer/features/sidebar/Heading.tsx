import { useState, type ReactNode } from "react";
import {
  SECTION_NAME_LENGTH,
  sectionNameProblem,
  type Section,
} from "../../../shared/sections";
import { Dialog } from "../../ui/Dialog";
import { Icon } from "../../ui/icons";
import { Menu, type MenuItem } from "../../ui/Menu";
import { RenameInput } from "./RenameInput";
import styles from "./sidebar.module.css";

/** What can be done with the user's own sections (F32). */
export interface SectionActions {
  /** Null: no chat is put in it. */
  readonly create: (name: string, chatId: string | null) => void;
  readonly rename: (sectionId: string, name: string) => void;
  readonly move: (sectionId: string, by: -1 | 1) => void;
  readonly remove: (sectionId: string) => void;
  readonly put: (chatId: string, sectionId: string | null) => void;
}

/** A heading in the chat list; one of the user's own can be changed. */
export function Heading(props: {
  readonly label: string;
  readonly isOpen: boolean;
  readonly onToggle: () => void;
  readonly own: Section | undefined;
  readonly sections: readonly Section[];
  readonly actions: SectionActions;
  /** Chats that go back to Recents if it is deleted, shown or not. */
  readonly held: number;
  /** The filter button. */
  readonly children: ReactNode;
}) {
  const { own, sections, actions } = props;
  const [isRenaming, setRenaming] = useState(false);
  const [isAsking, setAsking] = useState(false);
  if (own !== undefined && isRenaming) {
    return (
      <RenameInput
        className={styles["rename"]}
        title={own.name}
        label="Section name"
        maxLength={SECTION_NAME_LENGTH}
        problem={(name) => sectionNameProblem(name, own.sectionId, sections)}
        onRename={(name) => {
          actions.rename(own.sectionId, name);
        }}
        onClose={() => {
          setRenaming(false);
        }}
      />
    );
  }
  return (
    <div className={styles["labelRow"]}>
      <h2 className={styles["label"]}>
        <button
          type="button"
          aria-expanded={props.isOpen}
          onClick={props.onToggle}
        >
          <span>{props.label}</span>
          <Icon name="chevronDown" />
        </button>
      </h2>
      {own !== undefined && (
        <div className={styles["options"]}>
          <Menu
            label={`Options for section ${own.name}`}
            buttonLabel={`Options for section ${own.name}`}
            button="⋯"
            isFloating
            items={headingMenu(own, sections, actions, {
              rename: () => {
                setRenaming(true);
              },
              remove: () => {
                if (props.held > 0) setAsking(true);
                else actions.remove(own.sectionId);
              },
            })}
          />
        </div>
      )}
      {props.children}
      {own !== undefined && isAsking && (
        <Dialog
          title="Delete this section?"
          confirm="Delete section"
          isEscapable
          onConfirm={() => {
            setAsking(false);
            actions.remove(own.sectionId);
          }}
          onCancel={() => {
            setAsking(false);
          }}
        >
          <p>“{own.name}” is removed. Its chats are kept, outside it.</p>
        </Dialog>
      )}
    </div>
  );
}

function headingMenu(
  { sectionId }: Section,
  sections: readonly Section[],
  actions: SectionActions,
  on: { readonly rename: () => void; readonly remove: () => void },
): readonly MenuItem[] {
  const at = sections.findIndex((each) => each.sectionId === sectionId);
  const move = (id: string, label: string, by: -1 | 1): MenuItem => ({
    id,
    label,
    isAction: true,
    onSelect: () => {
      actions.move(sectionId, by);
    },
  });
  return [
    { id: "rename", label: "Rename", isAction: true, onSelect: on.rename },
    ...(at > 0 ? [move("up", "Move up", -1)] : []),
    ...(at < sections.length - 1 ? [move("down", "Move down", 1)] : []),
    {
      id: "delete",
      label: "Delete",
      isAction: true,
      isSeparated: true,
      isDanger: true,
      onSelect: on.remove,
    },
  ];
}
