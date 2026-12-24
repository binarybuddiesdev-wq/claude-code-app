import type { ChatFlag, ChatSummary } from "../../../shared/ipc";
import type { MenuItem } from "../../ui/Menu";

export interface ProjectName {
  readonly projectId: string;
  readonly name: string;
}

/** What can be done with a chat, the same in the sidebar and under its title. */
export function chatMenu(
  chat: ChatSummary,
  projects: readonly ProjectName[],
  on: {
    readonly rename: () => void;
    readonly remove: () => void;
    readonly flag: (flag: ChatFlag, value: boolean) => void;
    readonly move: (projectId: string | null) => void;
    readonly link: (action: "copyLink" | "openWindow") => void;
  },
) {
  const action = (
    id: string,
    label: string,
    shortcut: string,
    onSelect: () => void,
  ): MenuItem => ({ id, label, shortcut, isAction: true, onSelect });
  const items = [
    action("pin", chat.isPinned ? "Unpin" : "Pin", "P", () => {
      on.flag("isPinned", !chat.isPinned);
    }),
    action(
      "unread",
      chat.isUnread ? "Mark as read" : "Mark as unread",
      "U",
      () => {
        on.flag("isUnread", !chat.isUnread);
      },
    ),
    action("rename", "Rename", "R", on.rename),
    {
      id: "window",
      label: "Open in new window",
      isAction: true,
      onSelect: () => {
        on.link("openWindow");
      },
    },
    {
      id: "link",
      label: "Copy link",
      isAction: true,
      onSelect: () => {
        on.link("copyLink");
      },
    },
  ];
  const current = projects.find((each) => each.projectId === chat.projectId);
  const choice = (projectId: string | null, label: string): MenuItem => ({
    id: projectId ?? "none",
    label,
    isSelected: (current?.projectId ?? null) === projectId,
    onSelect: () => {
      on.move(projectId);
    },
  });
  const submenus =
    projects.length === 0
      ? []
      : [
          {
            label: "Move to project",
            isSeparated: true,
            value: current?.name ?? "",
            items: [
              choice(null, "No project"),
              ...projects.map((each) => choice(each.projectId, each.name)),
            ],
          },
        ];
  const tail: readonly MenuItem[] = [
    {
      ...action(
        "archive",
        chat.isArchived ? "Unarchive" : "Archive",
        "A",
        () => {
          on.flag("isArchived", !chat.isArchived);
        },
      ),
      isSeparated: true,
    },
    {
      ...action("delete", "Delete", "Backspace", on.remove),
      isDanger: true,
    },
  ];
  return { items, submenus, tail };
}
