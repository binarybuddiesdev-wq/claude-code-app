import { Notification, type BrowserWindow } from "electron";
import type { ChatEvent } from "../../shared/chat";
import type { Preferences } from "../../shared/preferences";

/** Says that a reply needs you, never what it says (S39). */
export function notify(
  window: BrowserWindow,
  event: ChatEvent,
  wanted: Preferences,
): void {
  const body =
    event.kind === "turn_end" && wanted.isNotifyingReplies
      ? "Claude has replied"
      : event.kind === "approval_request" && wanted.isNotifyingApprovals
        ? "Claude is waiting for your approval"
        : undefined;
  if (body === undefined || window.isFocused()) return;
  const note = new Notification({ title: "Claude Code App", body });
  note.on("click", () => {
    window.show();
    window.focus();
  });
  note.show();
}
