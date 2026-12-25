import type { ReactNode } from "react";
import { Icon } from "../../ui/icons";
import { Menu, type MenuItem } from "../../ui/Menu";

/** The "+" button and its rows, in the desktop app's order (05 §5). */
export function PlusMenu(of: {
  readonly opens: "up" | "down";
  readonly skills: readonly { readonly name: string }[];
  readonly onOpen: () => void;
  readonly onUpload: () => void;
  readonly onAddFolder: (() => void) | undefined;
  readonly onSkill: (name: string) => void;
  /** Absent in a window that shows only its chat. */
  readonly onShowPlugins: (() => void) | undefined;
}) {
  const items: MenuItem[] = [
    {
      id: "upload",
      label: "Upload",
      detail: "Ctrl+U",
      icon: <Icon name="upload" />,
      isAction: true,
      onSelect: of.onUpload,
    },
  ];
  if (of.onAddFolder !== undefined) {
    items.push({
      id: "folder",
      label: "Add folder",
      icon: <Icon name="folder" />,
      isAction: true,
      onSelect: of.onAddFolder,
    });
  }
  const skills: MenuItem[] = of.skills.map((skill, index) => ({
    id: `skill-${skill.name}`,
    label: skill.name,
    icon: <Icon name="file" />,
    isAction: true,
    isSeparated: index === 0 && of.onShowPlugins !== undefined,
    onSelect: () => {
      of.onSkill(skill.name);
    },
  }));
  const open = of.onShowPlugins;
  const page = (id: string, label: string, icon: ReactNode): MenuItem => ({
    id,
    label,
    icon,
    isAction: true,
    isPinned: true,
    onSelect: () => {
      open?.();
    },
  });
  const plugins =
    open === undefined
      ? skills
      : [
          page("connectors", "Connectors", <Icon name="blocks" />),
          ...skills,
          {
            ...page("manage", "Add or manage plugins", <Icon name="plug" />),
            isSeparated: true,
          },
        ];
  return (
    <Menu
      label="Add files or folder"
      buttonLabel="Add files or folder"
      button={<Icon name="plus" />}
      opens={of.opens}
      onOpen={of.onOpen}
      items={items}
      submenus={[
        {
          label: "Plugins",
          icon: <Icon name="plug" />,
          value: "",
          isSeparated: true,
          search: "Search plugins",
          items: plugins,
        },
      ]}
    />
  );
}
