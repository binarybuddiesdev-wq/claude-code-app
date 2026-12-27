/** Own line icons on a 16px grid; drawn here so no icon package is needed. */
const PATHS = {
  plus: "M8 3v10M3 8h10",
  menu: "M2.5 4.5h11M2.5 8h11M2.5 11.5h8",
  ellipsis: "M3 8h.8M7.6 8h.8M12.2 8h.8",
  back: "M10 3.5 5.5 8l4.5 4.5",
  forward: "M6 3.5 10.5 8 6 12.5",
  chats:
    "M3 3.5h10a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1H8L4.5 13v-2.5H3a1 1 0 0 1-1-1v-5a1 1 0 0 1 1-1z",
  close: "M4 4l8 8M12 4l-8 8",
  folderPlus:
    "M8 13H3a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h3l1.5 1.5H13a1 1 0 0 1 1 1V8M11.5 10v4M9.5 12h4",
  skill: "M4 2.5h7.5v11H4a1.5 1.5 0 0 1 0-3h7.5M6 5h3.5M6 7.5h3.5",
  memory:
    "M8 3.5a2 2 0 0 0-3.8.7A2.3 2.3 0 0 0 3 8a2.3 2.3 0 0 0 1.6 3.8A2 2 0 0 0 8 12.5zM8 3.5a2 2 0 0 1 3.8.7A2.3 2.3 0 0 1 13 8a2.3 2.3 0 0 1-1.6 3.8 2 2 0 0 1-3.4.7",
  upload: "M8 10.5v-8M4.5 6 8 2.5 11.5 6M3 13.5h10",
  blocks:
    "M2.5 2.5h4.5V7H2.5zM2.5 9h4.5v4.5H2.5zM9 9h4.5v4.5H9zM9 2.5h4.5V7H9z",
  download: "M8 2.5v8M4.5 7.5 8 11l3.5-3.5M3 13.5h10",
  clock: "M8 2a6 6 0 1 1 0 12A6 6 0 0 1 8 2zM8 4.8V8l2.2 1.5",
  plug: "M6 2v3.5M10 2v3.5M4 5.5h8V8a4 4 0 0 1-8 0zM8 12v2",
  project: "M3.5 6.5h9v7h-9zM5 4.5h6M6 2.5h4",
  edit: "M3 13l.7-3L11 2.7a1.4 1.4 0 0 1 2 2L5.7 12z",
  retry: "M13 8a5 5 0 1 1-1.5-3.6M11.8 2v2.6H9.2",
  sidebar: "M2.5 3.5h11v9h-11zM6 3.5v9",
  folder:
    "M2.5 4.5a1 1 0 0 1 1-1h2.8l1.4 1.5h4.8a1 1 0 0 1 1 1v5.5a1 1 0 0 1-1 1h-9a1 1 0 0 1-1-1z",
  chevronDown: "M4.5 6.5 8 10l3.5-3.5",
  arrowUp: "M8 13V3M3.5 7.5 8 3l4.5 4.5",
  arrowDown: "M8 3v10M3.5 8.5 8 13l4.5-4.5",
  stop: "M5 5h6v6H5z",
  copy: "M5.5 5.5h8v8h-8zM10.5 5.5v-3h-8v8h3",
  check: "M3 8.5 6.5 12 13 4.5",
  terminal: "M2.5 3.5h11v9h-11zM5 6.5 7 8 5 9.5M8.5 10h2.5",
  file: "M4 2.5h5l3 3v8H4zM9 2.5v3h3",
  search: "M7 11.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9zM10.5 10.5 13.5 13.5",
  tool: "M10 2.5a3 3 0 0 0-2.8 4L2.8 11a1.4 1.4 0 0 0 2 2l4.5-4.4a3 3 0 0 0 4-2.8l-2 1.2-1.8-1.8z",
  user: "M8 8a2.7 2.7 0 1 0 0-5.4A2.7 2.7 0 0 0 8 8zM3 13.5c.6-2.3 2.5-3.5 5-3.5s4.4 1.2 5 3.5",
  gauge: "M8 2a6 6 0 1 1 0 12A6 6 0 0 1 8 2zM8 5v3.5",
  palette:
    "M8 2a6 6 0 1 0 0 12c1 0 1.3-.8 1-1.5-.4-1 .3-1.8 1.3-1.8H12c1.2 0 2-.9 2-2C14 4.7 11.3 2 8 2zM5 7h.01M7 4.8h.01M10.2 5.2h.01",
  sparkle: "M8 2.5 9.4 6.6 13.5 8 9.4 9.4 8 13.5 6.6 9.4 2.5 8 6.6 6.6z",
  bell: "M4 11V7a4 4 0 0 1 8 0v4zM3 11h10M6.8 13.5h2.4",
  shield: "M8 2 13 4v4c0 3-2 5-5 6-3-1-5-3-5-6V4z",
  code: "M5 5 2 8l3 3M11 5l3 3-3 3M9.3 3.5l-2.6 9",
  monitor: "M2.5 3h11v8h-11zM6 13.5h4M8 11v2.5",
  sun: "M8 5.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5zM8 1.5V3M8 13v1.5M1.5 8H3M13 8h1.5M3.4 3.4l1 1M11.6 11.6l1 1M12.6 3.4l-1 1M4.4 11.6l-1 1",
  moon: "M13 9.5A5.5 5.5 0 0 1 6.5 3 5.5 5.5 0 1 0 13 9.5z",
  gear: "M8 6a2 2 0 1 1 0 4 2 2 0 0 1 0-4zM6.9 2h2.2l.3 1.6 1.2.7 1.5-.5 1.1 1.9-1.2 1.1v1.4l1.2 1.1-1.1 1.9-1.5-.5-1.2.7-.3 1.6H6.9l-.3-1.6-1.2-.7-1.5.5-1.1-1.9L4 8.7V7.3L2.8 6.2l1.1-1.9 1.5.5 1.2-.7z",
  help: "M8 2a6 6 0 1 1 0 12A6 6 0 0 1 8 2zM6.2 6.2a1.8 1.8 0 1 1 2.6 1.6c-.5.3-.8.6-.8 1.2M8 11.3v.1",
  globe:
    "M8 2a6 6 0 1 1 0 12A6 6 0 0 1 8 2zM2 8h12M8 2c2.7 3.3 2.7 8.7 0 12M8 2c-2.7 3.3-2.7 8.7 0 12",
  plans: "M2.5 4l1 1 2-2M2.5 9l1 1 2-2M8 4h6M8 9h6M8 13h6",
  filter: "M2.5 4.5h11M4.5 8h7M6.5 11.5h3",
  pin: "M5.5 2.500h5M6.500 2.500v4L4.500 9.500h7L9.500 6.500v-4M8 9.500v4",
  unread: "M2.500 4h11v8h-11zM2.500 4.500 8 9l5.500-4.500",
  archive: "M2.500 3h11v3h-11zM3.500 6v7h9V6M6.500 8.500h3",
  trash:
    "M3 4.500h10M6 4.500v-2h4v2M4.500 4.500l.5 9h6l.5-9M6.800 7v4M9.200 7v4",
  ghost:
    "M3.5 13.5V7a4.500 4.500 0 0 1 9 0v6.5l-2.25-1.5-2.25 1.5-2.25-1.5ZM6 7h.01M10 7h.01",
} as const;

export function Icon({ name }: { readonly name: keyof typeof PATHS }) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.3"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={PATHS[name]} />
    </svg>
  );
}
