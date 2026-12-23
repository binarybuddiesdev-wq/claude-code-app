import type { ChatFlag, ChatSummary } from "../../../shared/ipc";
import type { MenuItem } from "../../ui/Menu";

/** What can be done with a chat, the same in the sidebar and under its title. */
export function chatMenu(
  chat: ChatSummary,
  on: {
    readonly rename: () => void;
    readonly remove: () => void;
    readonly flag: (flag: ChatFlag, value: boolean) => void;
  },
): readonly MenuItem[] {
  const action = (id: string, label: string, onSelect: () => void) => ({
    id,
    label,
    isAction: true,
    onSelect,
  });
  return [
    action("pin", chat.isPinned ? "Unpin" : "Pin", () => {
      on.flag("isPinned", !chat.isPinned);
    }),
    action("rename", "Rename", on.rename),
    action("archive", chat.isArchived ? "Unarchive" : "Archive", () => {
      on.flag("isArchived", !chat.isArchived);
    }),
    action("delete", "Delete", on.remove),
  ];
}
