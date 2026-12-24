/** A chat's link (F29). Only this app's Search reads it; nothing is registered with Windows (S8). */
import { z } from "zod";

const PREFIX = "claude-code-app://chat/";

export const chatLink = (chatId: string) => `${PREFIX}${chatId}`;

/** The chat a pasted link names, or undefined when the text is not one. */
export function chatIdFromLink(text: string): string | undefined {
  const trimmed = text.trim();
  if (!trimmed.startsWith(PREFIX)) return undefined;
  const id = z.uuid().safeParse(trimmed.slice(PREFIX.length));
  return id.success ? id.data : undefined;
}
