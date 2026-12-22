import type { PermissionMode } from "../../../shared/chat";
import { Menu } from "../../ui/Menu";

export const MODES: readonly {
  readonly id: PermissionMode;
  readonly label: string;
  readonly description: string;
}[] = [
  {
    id: "manual",
    label: "Manual",
    description: "Claude asks before using tools that need your permission.",
  },
  {
    id: "acceptEdits",
    label: "Accept edits",
    description:
      "File edits in the folder apply without asking. Commands still ask.",
  },
  {
    id: "plan",
    label: "Plan",
    description: "Claude only reads and proposes a plan.",
  },
  {
    id: "auto",
    label: "Auto",
    description:
      "Claude runs on its own, without asking unless something looks unsafe.",
  },
];

/** F5, S28: the mode is always on screen, and each choice says what it skips. */
export function ModeMenu(props: {
  readonly mode: PermissionMode;
  readonly opens: "up" | "down";
  readonly onSelect: (mode: PermissionMode) => void;
}) {
  return (
    <Menu
      label="Permission mode"
      heading="Permission mode"
      opens={props.opens}
      align="end"
      button={MODES.find(({ id }) => id === props.mode)?.label}
      items={MODES.map((each) => ({
        id: each.id,
        label: each.label,
        description: each.description,
        isSelected: each.id === props.mode,
        onSelect: () => {
          props.onSelect(each.id);
        },
      }))}
    />
  );
}
