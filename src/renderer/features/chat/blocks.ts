import type { ChatStatus } from "../../../shared/chat";
import type { Item } from "../../stores/apply-event";

export type Tool = Extract<Item, { kind: "tool" }>;
type Step = Extract<Item, { kind: "tool" | "thinking" }>;

/** What the list draws: one item, or a run of finished steps folded into a row. */
export type Block =
  | { readonly id: number; readonly item: Item }
  | { readonly id: number; readonly steps: readonly Step[] };

/** Fewer than this are quicker to read than to unfold. */
const FOLDED_FROM = 2;

const isStep = (item: Item): item is Step =>
  item.kind === "tool" || item.kind === "thinking";

/**
 * An answered request whose step is shown says nothing the step does not. A question is
 * the other way round: its card says more than the step, unless it was denied.
 */
export function withoutAnswered(items: readonly Item[]): readonly Item[] {
  const calls = new Set(
    items.flatMap((item) => (item.kind === "tool" ? [item.toolUseId] : [])),
  );
  const asked = new Set(
    items.flatMap((item) =>
      item.kind === "approval" &&
      item.questions !== undefined &&
      item.decision !== "deny"
        ? [item.toolUseId]
        : [],
    ),
  );
  return items.filter((item) => {
    if (item.kind === "tool") return !asked.has(item.toolUseId);
    if (item.kind !== "approval") return true;
    return (
      item.decision === undefined ||
      item.answers !== undefined ||
      !calls.has(item.toolUseId)
    );
  });
}

/** Folds each run of steps that Claude has moved on from (F3). */
export function blocksOf(items: readonly Item[]): readonly Block[] {
  const blocks: Block[] = [];
  let run: Step[] = [];
  const end = (isOver: boolean) => {
    const [first] = run;
    const isLong = run.filter((step) => step.kind === "tool").length;
    if (first !== undefined && isOver && isLong >= FOLDED_FROM) {
      blocks.push({ id: first.id, steps: run });
    } else for (const item of run) blocks.push({ id: item.id, item });
    run = [];
  };
  for (const item of items) {
    if (isStep(item)) {
      run.push(item);
      continue;
    }
    // A request belongs to the steps before it, which stay in view with it.
    end(item.kind !== "approval" || item.decision !== undefined);
    blocks.push({ id: item.id, item });
  }
  end(false);
  return blocks;
}

/** The replies that end an answer: only these carry buttons (F18). */
export function answers(
  items: readonly Item[],
  status: ChatStatus,
): ReadonlySet<number> {
  const found = new Set<number>();
  items.forEach((item, index) => {
    if (item.kind !== "assistant") return;
    const next = items[index + 1];
    const isLast =
      next === undefined
        ? status === "idle" || status === "finishing"
        : !isStep(next) &&
          next.kind !== "approval" &&
          next.kind !== "assistant";
    if (isLast) found.add(item.id);
  });
  return found;
}
