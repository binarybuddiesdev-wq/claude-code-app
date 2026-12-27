import { createContext } from "react";
import type { Result } from "../../../shared/errors";
import type { UndoPreview } from "../../../shared/ipc";

export interface StepActions {
  /** Opens the file a step worked on in a text editor (F46). */
  openInEditor(toolUseId: string): Promise<Result<void>>;
  previewUndo(checkpoint: string): Promise<Result<UndoPreview>>;
  undo(checkpoint: string): Promise<Result<void>>;
  /** Shows the file beside the chat (F47). */
  show(toolUseId: string, path: string): void;
}

/** Null where a chat's files cannot be reached, as in a test of one row. */
export const StepActionsContext = createContext<StepActions | null>(null);
