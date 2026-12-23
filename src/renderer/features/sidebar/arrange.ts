import { z } from "zod";
import type { ChatSummary } from "../../../shared/ipc";
import type { ProjectName } from "./chat-menu";

/** Which chats the sidebar lists, and how (F29). */
export const ListViewSchema = z.object({
  status: z.enum(["active", "archived", "all"]).catch("active"),
  within: z.enum(["all", "1", "3", "7", "30"]).catch("all"),
  scheduled: z.enum(["shown", "hidden"]).catch("shown"),
  group: z.enum(["none", "date", "project"]).catch("none"),
  sort: z.enum(["activity", "created", "name"]).catch("activity"),
});
export type ListView = z.infer<typeof ListViewSchema>;
export const DEFAULT_VIEW: ListView = ListViewSchema.parse({});

const DAY = 86_400_000;

/** Whole days between two moments, by the local calendar. */
function daysAgo(iso: string, now: Date): number {
  const start = (date: Date) => new Date(date).setHours(0, 0, 0, 0);
  return Math.round((start(now) - start(new Date(iso))) / DAY);
}

const AGES = [
  { label: "Today", upTo: 0 },
  { label: "Yesterday", upTo: 1 },
  { label: "Previous 7 days", upTo: 7 },
  { label: "Older", upTo: Infinity },
];

export interface Section {
  readonly label: string;
  readonly chats: readonly ChatSummary[];
}

export function arrange(
  chats: readonly ChatSummary[],
  view: ListView,
  projects: readonly ProjectName[],
  now: Date,
): readonly Section[] {
  const kept = chats.filter(
    (chat) =>
      (view.status === "all" ||
        chat.isArchived === (view.status === "archived")) &&
      (view.within === "all" ||
        now.getTime() - Date.parse(chat.updatedAt) <=
          Number(view.within) * DAY) &&
      (view.scheduled === "shown" || !chat.isScheduled),
  );
  const sorted = kept.toSorted((a, b) => {
    if (view.sort === "name") return a.title.localeCompare(b.title);
    const at = view.sort === "created" ? "createdAt" : "updatedAt";
    return b[at].localeCompare(a[at]);
  });
  const rest = sorted.filter((chat) => !chat.isPinned);
  const known = new Set(projects.map((each) => each.projectId));
  const groups: readonly Section[] =
    view.group === "date"
      ? AGES.map(({ label, upTo }, index) => ({
          label,
          chats: rest.filter((chat) => {
            const age = daysAgo(chat.updatedAt, now);
            return age <= upTo && age > (AGES[index - 1]?.upTo ?? -Infinity);
          }),
        }))
      : view.group === "project"
        ? [
            ...projects.map((project) => ({
              label: project.name,
              chats: rest.filter(
                (chat) => chat.projectId === project.projectId,
              ),
            })),
            {
              label: "No project",
              chats: rest.filter((chat) => !known.has(chat.projectId ?? "")),
            },
          ]
        : [{ label: "Recents", chats: rest }];
  const pinned = { label: "Pinned", chats: sorted.filter((c) => c.isPinned) };
  return [pinned, ...groups].filter((section) => section.chats.length > 0);
}
