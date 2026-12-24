import { z } from "zod";
import type { ChatSummary } from "../../../shared/ipc";
import type { Section } from "../../../shared/sections";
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

/** A heading and the chats under it. */
export interface Group {
  /** Not the label: a section may be called "Recents" too (F32). */
  readonly id: string;
  readonly label: string;
  readonly chats: readonly ChatSummary[];
  /** Set for one of the user's own. */
  readonly section?: Section;
  /** Said in place of the chats when a section shows none. */
  readonly note?: string;
}

export function arrange(
  chats: readonly ChatSummary[],
  view: ListView,
  projects: readonly ProjectName[],
  sections: readonly Section[],
  now: Date,
): readonly Group[] {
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
  const unpinned = sorted.filter((chat) => !chat.isPinned);
  const own: readonly Group[] = sections.map((section) => {
    const { sectionId, name } = section;
    const held = unpinned.filter((chat) => chat.sectionId === sectionId);
    const isHiding = chats.some(
      (chat) =>
        chat.sectionId === sectionId && !chat.isPinned && !chat.isArchived,
    );
    const note = isHiding ? "No chats match" : "No chats";
    return {
      id: sectionId,
      label: name,
      chats: held,
      section,
      ...(held.length === 0 ? { note } : {}),
    };
  });
  const mine = new Set(sections.map((each) => each.sectionId));
  const rest = unpinned.filter((chat) => !mine.has(chat.sectionId ?? ""));
  const known = new Set(projects.map((each) => each.projectId));
  const groups: readonly Group[] =
    view.group === "date"
      ? AGES.map(({ label, upTo }, index) => ({
          id: label,
          label,
          chats: rest.filter((chat) => {
            const age = daysAgo(chat.updatedAt, now);
            return age <= upTo && age > (AGES[index - 1]?.upTo ?? -Infinity);
          }),
        }))
      : view.group === "project"
        ? [
            ...projects.map((project) => ({
              id: project.projectId,
              label: project.name,
              chats: rest.filter(
                (chat) => chat.projectId === project.projectId,
              ),
            })),
            {
              id: "none",
              label: "No project",
              chats: rest.filter((chat) => !known.has(chat.projectId ?? "")),
            },
          ]
        : [{ id: "recents", label: "Recents", chats: rest }];
  const pinned: Group = {
    id: "pinned",
    label: "Pinned",
    chats: sorted.filter((chat) => chat.isPinned),
  };
  // A section stays when empty, so that a chat can be put in it.
  return [pinned, ...own, ...groups].filter(
    (group) => group.section !== undefined || group.chats.length > 0,
  );
}
