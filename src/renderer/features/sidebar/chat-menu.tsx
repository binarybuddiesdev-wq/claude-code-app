import type { ChatFlag, ChatSummary } from "../../../shared/ipc";
import type { Section } from "../../../shared/sections";
import { Icon } from "../../ui/icons";
import type { MenuItem } from "../../ui/Menu";

export interface ProjectName {
  readonly projectId: string;
  readonly name: string;
}

/** What can be done with a chat, the same in the sidebar and under its title. */
export function chatMenu(
  chat: ChatSummary,
  projects: readonly ProjectName[],
  sections: readonly Section[],
  on: {
    readonly rename: () => void;
    readonly remove: () => void;
    readonly flag: (flag: ChatFlag, value: boolean) => void;
    readonly move: (projectId: string | null) => void;
    readonly section: (sectionId: string | null) => void;
    readonly newSection: () => void;
    readonly link: (action: "copyLink" | "openWindow" | "export") => void;
  },
) {
  const action = (
    id: string,
    label: string,
    shortcut: string,
    icon: Parameters<typeof Icon>[0]["name"],
    onSelect: () => void,
  ): MenuItem => ({
    id,
    label,
    shortcut,
    icon: <Icon name={icon} />,
    isAction: true,
    onSelect,
  });
  const items = [
    action("pin", chat.isPinned ? "Unpin" : "Pin", "P", "pin", () => {
      on.flag("isPinned", !chat.isPinned);
    }),
    action(
      "unread",
      chat.isUnread ? "Mark as read" : "Mark as unread",
      "U",
      "unread",
      () => {
        on.flag("isUnread", !chat.isUnread);
      },
    ),
    action("rename", "Rename", "R", "edit", on.rename),
    {
      id: "window",
      icon: <Icon name="monitor" />,
      label: "Open in new window",
      isAction: true,
      onSelect: () => {
        on.link("openWindow");
      },
    },
    {
      id: "link",
      icon: <Icon name="copy" />,
      label: "Copy link",
      isAction: true,
      onSelect: () => {
        on.link("copyLink");
      },
    },
    {
      id: "export",
      icon: <Icon name="download" />,
      label: "Export as Markdown",
      isAction: true,
      onSelect: () => {
        on.link("export");
      },
    },
  ];
  const choices = (
    current: string | null,
    none: string,
    each: readonly (readonly [id: string, name: string])[],
    choose: (id: string | null) => void,
  ): readonly MenuItem[] => {
    const known = each.some(([id]) => id === current) ? current : null;
    return [[null, none] as const, ...each].map(([id, label]) => ({
      id: id ?? "none",
      label,
      isSelected: id === known,
      onSelect: () => {
        choose(id);
      },
    }));
  };
  const project = projects.find((each) => each.projectId === chat.projectId);
  const submenus = [
    {
      label: "Move to section",
      icon: <Icon name="folder" />,
      isSeparated: true,
      value: "",
      items: [
        ...(sections.length === 0
          ? []
          : choices(
              chat.sectionId,
              "No section",
              sections.map((each) => [each.sectionId, each.name]),
              on.section,
            )),
        {
          id: "new",
          label: "New section",
          isAction: true,
          isSeparated: sections.length > 0,
          onSelect: on.newSection,
        },
      ],
    },
    ...(projects.length === 0
      ? []
      : [
          {
            label: "Move to project",
            icon: <Icon name="project" />,
            value: project?.name ?? "",
            items: choices(
              chat.projectId,
              "No project",
              projects.map((each) => [each.projectId, each.name]),
              on.move,
            ),
          },
        ]),
  ];
  const tail: readonly MenuItem[] = [
    {
      ...action(
        "archive",
        chat.isArchived ? "Unarchive" : "Archive",
        "A",
        "archive",
        () => {
          on.flag("isArchived", !chat.isArchived);
        },
      ),
      isSeparated: true,
    },
    {
      ...action("delete", "Delete", "Backspace", "trash", on.remove),
      isDanger: true,
    },
  ];
  return { items, submenus, tail, isTall: true };
}
