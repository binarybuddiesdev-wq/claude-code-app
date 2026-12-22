/** Own line icons on a 16px grid; drawn here so no icon package is needed. */
const PATHS = {
  plus: "M8 3v10M3 8h10",
  sidebar: "M2.5 3.5h11v9h-11zM6 3.5v9",
  folder:
    "M2.5 4.5a1 1 0 0 1 1-1h2.8l1.4 1.5h4.8a1 1 0 0 1 1 1v5.5a1 1 0 0 1-1 1h-9a1 1 0 0 1-1-1z",
  chevronDown: "M4.5 6.5 8 10l3.5-3.5",
  arrowUp: "M8 13V3M3.5 7.5 8 3l4.5 4.5",
  arrowDown: "M8 3v10M3.5 8.5 8 13l4.5-4.5",
  stop: "M5 5h6v6H5z",
  copy: "M5.5 5.5h8v8h-8zM10.5 5.5v-3h-8v8h3",
  check: "M3 8.5 6.5 12 13 4.5",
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
