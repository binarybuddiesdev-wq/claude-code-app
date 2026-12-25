import type { ReactNode } from "react";
import { Icon } from "../../ui/icons";
import { Menu, type MenuItem } from "../../ui/Menu";

/** "claude.ai Google Drive" and "plugin:docs:docs" as a person would call them. */
const shortName = (name: string) =>
  name.replace(/^claude\.ai /, "").replace(/^plugin:[^:]+:/, "");

// What a connector that is not in use is waiting for.
const STATUS_WORDS: Readonly<Record<string, string>> = {
  pending: "Connecting",
  "needs-auth": "Sign in",
  failed: "Failed",
  disabled: "Off",
};

/** The "+" button and its rows, in the desktop app's order (05 §5). */
export function PlusMenu(of: {
  readonly opens: "up" | "down";
  readonly skills: readonly { readonly name: string }[];
  readonly connectors: readonly {
    readonly name: string;
    readonly status: string;
  }[];
  readonly isMemoryOn: boolean;
  readonly onMemory: (isOn: boolean) => void;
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
      icon: <Icon name="folderPlus" />,
      isAction: true,
      onSelect: of.onAddFolder,
    });
  }
  const skills: MenuItem[] = of.skills.map((skill, index) => ({
    id: `skill-${skill.name}`,
    label: skill.name,
    icon: <Icon name="skill" />,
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
  const manage = {
    ...page("manage", "Add or manage plugins", <Icon name="plug" />),
    detail: "↗",
    isSeparated: true,
  };
  const connectors: MenuItem = {
    ...page("connectors", "Connectors", <Icon name="blocks" />),
    children: [
      // Those in use first, as they are the ones looked for.
      ...[...of.connectors]
        .sort(
          (a, b) =>
            Number(b.status === "connected") - Number(a.status === "connected"),
        )
        .map((each) => ({
          ...page(
            `connector-${each.name}`,
            shortName(each.name),
            <Icon name="plug" />,
          ),
          ...(each.status === "connected"
            ? {}
            : { detail: STATUS_WORDS[each.status] ?? each.status }),
        })),
      {
        ...page("tools", "Manage connectors", <Icon name="gear" />),
        detail: "↗",
        isSeparated: of.connectors.length > 0,
      },
    ],
  };
  const plugins = open === undefined ? skills : [connectors, ...skills, manage];
  return (
    <Menu
      label="Add files or folder"
      buttonLabel="Add files or folder"
      button={<Icon name="plus" />}
      opens={of.opens}
      onOpen={of.onOpen}
      items={items}
      tail={[
        {
          id: "memory",
          label: "Memory",
          icon: <Icon name="memory" />,
          isSelected: of.isMemoryOn,
          isSeparated: true,
          onSelect: () => {
            of.onMemory(!of.isMemoryOn);
          },
        },
      ]}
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
