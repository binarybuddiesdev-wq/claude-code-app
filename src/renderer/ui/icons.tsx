/** Own line icons on a 16px grid; drawn here so no icon package is needed. */
const PATHS = {
  plus: "M8 3v10M3 8h10",
  menu: "M2.5 4.5h11M2.5 8h11M2.5 11.5h8",
  back: "M10 3.5 5.5 8l4.5 4.5",
  forward: "M6 3.5 10.5 8 6 12.5",
  chats:
    "M3 3.5h10a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1H8L4.5 13v-2.5H3a1 1 0 0 1-1-1v-5a1 1 0 0 1 1-1z",
  close: "M4 4l8 8M12 4l-8 8",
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
