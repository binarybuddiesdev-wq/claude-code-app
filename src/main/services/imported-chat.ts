import { err, ok, type Result } from "../../shared/errors";
import type { EventSink, TerminalSessions } from "../ports";
import type { ChatHistory } from "./chat-history";

export interface ImportedChatDependencies {
  readonly history: ChatHistory;
  readonly sessions: TerminalSessions;
  readonly sink: EventSink;
}

/**
 * Before an imported chat's own session exists, what it shows must be what Claude Code will
 * start from (F34). CHAT_CHANGED once it has been copied again, SESSION_LOST when the
 * terminal session is gone, and ok when there is nothing to do.
 */
export async function refreshCopy(
  deps: ImportedChatDependencies,
  chatId: string,
): Promise<Result<void>> {
  const found = await deps.history.get(chatId);
  if (!found.ok) return found;
  const { copyOf, sessionLost } = found.value;
  if (copyOf === null || sessionLost) return ok(undefined);
  let now;
  try {
    now = await deps.sessions.stamp(copyOf.sessionId);
  } catch {
    // Not knowing is not the same as gone (F9).
    return err("IO_ERROR", "The terminal session could not be read");
  }
  if (now === null) {
    const notice = {
      kind: "notice",
      text: "Claude Code no longer has this conversation",
      code: "SESSION_LOST",
    } as const;
    deps.history.record(chatId, notice);
    deps.sink.emit(chatId, notice);
    return err("SESSION_LOST", "The terminal session is gone");
  }
  if (now.size === copyOf.size && now.mtimeMs === copyOf.mtimeMs) {
    return ok(undefined);
  }
  const read = await deps.sessions.read(copyOf.sessionId);
  if (!read.ok) return read;
  const { events, size, mtimeMs } = read.value;
  const saved = await deps.history.replace(chatId, events, {
    sessionId: copyOf.sessionId,
    size,
    mtimeMs,
  });
  return saved.ok
    ? err("CHAT_CHANGED", "The terminal session had grown")
    : saved;
}
