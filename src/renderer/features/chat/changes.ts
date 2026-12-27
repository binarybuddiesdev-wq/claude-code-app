import type { Item } from "../../stores/apply-event";
import type { Tool } from "./blocks";
import { lineCounts } from "./step-text";

export interface FileChange {
  readonly path: string;
  readonly added: number;
  readonly removed: number;
  readonly edits: readonly Tool[];
}

/** The files each turn changed (F38), by the id of the message that began the turn. */
export function changedFiles(
  items: readonly Item[],
): ReadonlyMap<number, readonly FileChange[]> {
  const turns = new Map<number, Map<string, FileChange>>();
  let turn = -1;
  for (const item of items) {
    if (item.kind === "user") turn = item.id;
    if (item.kind !== "tool" || item.result?.isError !== false) continue;
    const lines = lineCounts(item.toolName, item.input);
    const path = item.input["file_path"];
    if (lines === undefined || typeof path !== "string") continue;
    const files = turns.get(turn) ?? new Map<string, FileChange>();
    const file = files.get(path);
    files.set(path, {
      path,
      added: (file?.added ?? 0) + lines.added,
      removed: (file?.removed ?? 0) + lines.removed,
      edits: [...(file?.edits ?? []), item],
    });
    turns.set(turn, files);
  }
  return new Map(
    [...turns].map(([id, files]) => [id, [...files.values()]] as const),
  );
}

/** By turn: whether its changes were undone, or the checkpoint Undo may go back to. */
export function undoStates(
  items: readonly Item[],
  changes: ReadonlyMap<number, unknown>,
): { readonly undone: ReadonlySet<number>; readonly last?: Undoable } {
  const undone = new Set<number>();
  let last: Undoable | undefined;
  for (const item of items) {
    if (item.kind !== "user" || !changes.has(item.id)) continue;
    if (item.isUndone === true) undone.add(item.id);
    else if (item.checkpoint !== undefined) {
      last = { turn: item.id, checkpoint: item.checkpoint };
    }
  }
  return { undone, ...(last === undefined ? {} : { last }) };
}

interface Undoable {
  readonly turn: number;
  readonly checkpoint: string;
}
