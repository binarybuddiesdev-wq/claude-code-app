import { ok, type Result } from "../../shared/errors";
import type { ChatStore, DataFiles, Dialogs } from "../ports";
import { chatMarkdown } from "./chat-markdown";

/** Writes a saved chat where the user says; the window names only the chat (F43). */
export async function exportChat(
  deps: {
    readonly store: ChatStore;
    readonly dialogs: Dialogs;
    readonly files: DataFiles;
    /** A name safe to offer in a save dialog, made from any text. */
    readonly nameFor: (name: string) => string;
  },
  chatId: string,
): Promise<Result<void>> {
  const chat = await deps.store.get(chatId);
  if (!chat.ok) return chat;
  const target = await deps.dialogs.pickSaveTarget(
    deps.nameFor(`${chat.value.title.slice(0, 80)}.md`),
  );
  if (target === null) return ok(undefined);
  // Read after the dialog, so what was said meanwhile is in it.
  const events = await deps.store.events(chatId);
  if (!events.ok) return events;
  return deps.files.write(target, chatMarkdown(chat.value.title, events.value));
}
