/** Unsent text, one per chat (F2). Kept in memory only. */
export interface Drafts {
  /** Whose text the box shows: a chat id, or one of the two below. */
  readonly at: string;
  readonly texts: Readonly<Record<string, string>>;
}

export const NEW_CHAT = "new";
/** An incognito chat's text, before and after it has an id (F31). */
export const INCOGNITO = "incognito";

export const noDrafts: Drafts = { at: NEW_CHAT, texts: {} };

export const textFor = (drafts: Drafts, key: string) => drafts.texts[key] ?? "";
export const shownText = (drafts: Drafts) => textFor(drafts, drafts.at);

export function write(drafts: Drafts, key: string, text: string): Drafts {
  return { ...drafts, texts: { ...drafts.texts, [key]: text } };
}

/** Shows `key`'s box and takes the text along: the same message, under a new name. */
export function moveTo(drafts: Drafts, key: string): Drafts {
  const text = shownText(drafts);
  const left = { ...write(drafts, drafts.at, ""), at: key };
  return text === "" ? { ...drafts, at: key } : write(left, key, text);
}

/** A message that was not sent, before anything typed since. */
export function putBack(drafts: Drafts, key: string, text: string): Drafts {
  const texts = [text, textFor(drafts, key)].filter((each) => each !== "");
  return write(drafts, key, texts.join("\n"));
}
