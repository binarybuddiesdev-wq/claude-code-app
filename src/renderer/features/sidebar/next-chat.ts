import type { ChatSummary } from "../../../shared/ipc";

/**
 * The chat before or after the open one, in the order the sidebar lists them, going round.
 * From none, the first or the last.
 */
export function nextChat(
  listed: readonly ChatSummary[],
  openId: string | null,
  step: 1 | -1,
): string | undefined {
  const at = listed.findIndex((chat) => chat.chatId === openId);
  const from = at === -1 && step === -1 ? 0 : at;
  return listed.at((from + step) % listed.length)?.chatId;
}
