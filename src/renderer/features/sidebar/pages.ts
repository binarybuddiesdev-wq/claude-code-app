/** The pages the sidebar may list, in the order it lists them (F33). */
export const PAGES = [
  { id: "projects", label: "Projects", icon: "project" },
  { id: "scheduled", label: "Scheduled", icon: "clock" },
  { id: "plugins", label: "Plugins", icon: "plug" },
] as const;

export type PageId = (typeof PAGES)[number]["id"];
