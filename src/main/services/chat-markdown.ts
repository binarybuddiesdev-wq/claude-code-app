import type { ChatEvent } from "../../shared/chat";

/**
 * Text with no image and no HTML left in it, so a preview of the file loads nothing
 * (S11). Code is changed too: telling it apart from text is what a hostile reply games.
 */
const inert = (text: string) =>
  text.replaceAll(/<(?=[A-Za-z/!?])/g, "< ").replaceAll("![", "! [");

const oneLine = (text: string) => text.replaceAll(/\s+/g, " ").trim();

/** A saved chat as one markdown file: what was said, not what was done (F43). */
export function chatMarkdown(
  title: string,
  events: readonly ChatEvent[],
): string {
  const turns: { who: string; readonly parts: Map<string, string> }[] = [];
  const turn = (who: string) => {
    const last = turns.at(-1);
    if (last?.who === who) return last.parts;
    const made = { who, parts: new Map<string, string>() };
    turns.push(made);
    return made.parts;
  };
  for (const [index, event] of events.entries()) {
    if (event.kind === "user_message") {
      const names = event.attachments?.map((each) => each.name) ?? [];
      const own = `said-${String(index)}`;
      turn("You").set(own, event.text);
      if (names.length > 0) {
        turn("You").set(
          `${own}-files`,
          `Attached: ${oneLine(names.join(", "))}`,
        );
      }
    } else if (event.kind === "assistant_text_delta") {
      const parts = turn("Claude");
      const before = parts.get(event.messageId) ?? "";
      parts.set(event.messageId, before + event.text);
    } else if (event.kind === "assistant_text") {
      turn("Claude").set(event.messageId, event.text);
    }
  }
  const body = turns.map(({ who, parts }) =>
    [`## ${who}`, ...[...parts.values()].filter((part) => part !== "")].join(
      "\n\n",
    ),
  );
  // Made safe whole, at the end: nothing joined afterwards can form a tag.
  return inert(`${[`# ${oneLine(title)}`, ...body].join("\n\n")}\n`);
}
