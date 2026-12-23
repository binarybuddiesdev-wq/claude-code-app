import { Notification, type BrowserWindow } from "electron";
import type { ChatEvent } from "../../shared/chat";

const BODIES: Partial<Record<ChatEvent["kind"], string>> = {
  turn_end: "Claude has replied",
  approval_request: "Claude is waiting for your approval",
};

/** Says that a reply needs you, never what it says (S39). */
export function notify(window: BrowserWindow, event: ChatEvent): void {
  const body = BODIES[event.kind];
  if (body === undefined || window.isFocused()) return;
  const note = new Notification({ title: "Claude Code App", body });
  note.on("click", () => {
    window.show();
    window.focus();
  });
  note.show();
}
