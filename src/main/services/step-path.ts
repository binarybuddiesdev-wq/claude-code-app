import type { ChatEvent } from "../../shared/chat";

/** The file a recorded step worked on; the window names only the step (S24). */
export function stepPath(
  events: readonly ChatEvent[],
  toolUseId: string,
): string | undefined {
  for (const event of events) {
    if (event.kind !== "tool_call" || event.toolUseId !== toolUseId) continue;
    const path = event.input["file_path"];
    return typeof path === "string" ? path : undefined;
  }
  return undefined;
}
