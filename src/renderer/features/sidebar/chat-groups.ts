import type { ChatSummary } from "../../../shared/ipc";

/** F8's groups, each with the most days back it holds. */
const GROUPS = [
  { label: "Today", days: 0 },
  { label: "Yesterday", days: 1 },
  { label: "Previous 7 days", days: 7 },
  { label: "Previous 30 days", days: 30 },
  { label: "Older", days: Infinity },
] as const;

const dayStart = (date: Date) =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();

/** `chats` is newest first and stays so within each group; empty groups are left out. */
export function groupChats(chats: readonly ChatSummary[], now: Date) {
  const today = dayStart(now);
  const groupOf = (chat: ChatSummary) => {
    // Rounded, so a 23 or 25 hour day still counts as one.
    const back = Math.round(
      (today - dayStart(new Date(chat.updatedAt))) / 86_400_000,
    );
    return GROUPS.find((group) => back <= group.days)?.label;
  };
  return GROUPS.map(({ label }) => ({
    label,
    chats: chats.filter((chat) => groupOf(chat) === label),
  })).filter((group) => group.chats.length > 0);
}
