import type { Item } from "../../stores/apply-event";

/** 05 §7: a reply that arrived just now is read out once, when it is complete. */
export function Announcer({ items }: { readonly items: readonly Item[] }) {
  const last = items.findLast((item) => item.kind === "assistant");
  const text = last?.isLive === true && !last.isStreaming ? last.text : "";
  return (
    <div className="visually-hidden" aria-live="polite" data-testid="announcer">
      {text}
    </div>
  );
}
