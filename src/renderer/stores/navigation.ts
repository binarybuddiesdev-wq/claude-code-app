/** Where the window can be, and the trail Back and Forward walk (F14). */
export type Place =
  | { readonly page: "chat"; readonly chatId: string | null }
  | { readonly page: "chats" }
  | { readonly page: "plugins" }
  | { readonly page: "scheduled" }
  | { readonly page: "projects" }
  | { readonly page: "project"; readonly projectId: string };

export interface Trail {
  readonly places: readonly Place[];
  readonly at: number;
}

export const atStart: Trail = {
  places: [{ page: "chat", chatId: null }],
  at: 0,
};

/** Equal places give equal keys. */
const key = (place: Place) => JSON.stringify(place);
const same = (a: Place | undefined, b: Place) =>
  a !== undefined && key(a) === key(b);

export function visit(trail: Trail, place: Place): Trail {
  if (same(trail.places[trail.at], place)) return trail;
  const places = [...trail.places.slice(0, trail.at + 1), place];
  return { places, at: places.length - 1 };
}

/** For a place that changed its name: a new chat that was given its id. */
export function replace(trail: Trail, place: Place): Trail {
  return { ...trail, places: trail.places.with(trail.at, place) };
}

export function step(trail: Trail, by: -1 | 1): Trail | undefined {
  const at = trail.at + by;
  return trail.places[at] === undefined ? undefined : { ...trail, at };
}

/** Leaves out a deleted chat, keeping the position. */
export function forget(trail: Trail, chatId: string): Trail {
  const places: Place[] = [];
  let at = 0;
  trail.places.forEach((place, index) => {
    const isGone = place.page === "chat" && place.chatId === chatId;
    if (!isGone && !same(places.at(-1), place)) places.push(place);
    if (index <= trail.at) at = Math.max(0, places.length - 1);
  });
  return places.length === 0 ? atStart : { places, at };
}
