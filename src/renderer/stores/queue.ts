import type { Attachment } from "../../shared/chat";

/** A message written while Claude works, waiting for the reply to end (F35). */
export interface Queued {
  readonly id: number;
  readonly text: string;
  readonly attachments: readonly Attachment[];
}

/** By chat, oldest first. Kept in memory only, as drafts are. */
export type Queues = Readonly<Record<string, readonly Queued[]>>;

const NONE: readonly Queued[] = [];

export const queuedFor = (queues: Queues, chatId: string | null) =>
  queues[chatId ?? ""] ?? NONE;

export const addTo = (
  queues: Queues,
  chatId: string,
  item: Queued,
): Queues => ({
  ...queues,
  [chatId]: [...queuedFor(queues, chatId), item],
});

export const without = (
  queues: Queues,
  chatId: string,
  id: number,
): Queues => ({
  ...queues,
  [chatId]: queuedFor(queues, chatId).filter((item) => item.id !== id),
});
