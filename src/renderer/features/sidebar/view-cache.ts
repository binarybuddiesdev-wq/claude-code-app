import { DEFAULT_VIEW, ListViewSchema, type ListView } from "./arrange";

const KEY = "sidebar-view";

/** How the list was last arranged; the default if that cannot be read. */
export function loadView(): ListView {
  try {
    return ListViewSchema.parse(
      JSON.parse(window.localStorage.getItem(KEY) ?? "{}"),
    );
  } catch {
    return DEFAULT_VIEW;
  }
}

export function saveView(view: ListView): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(view));
  } catch {
    // Storage is full or blocked: the choice lasts until the window closes.
  }
}
