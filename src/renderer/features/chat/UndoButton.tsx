import { use, useState } from "react";
import type { AppError } from "../../../shared/errors";
import { Dialog } from "../../ui/Dialog";
import { visible } from "../approvals/visible";
import { ERROR_MESSAGES } from "../health/error-messages";
import styles from "./chat.module.css";
import { StepActionsContext } from "./step-actions";

const said = (error: AppError) =>
  error.code === "NOT_FOUND"
    ? "There is nothing to undo."
    : ERROR_MESSAGES[error.code];

/** Takes the files back to before this answer, after saying what that does (F49). */
export function UndoButton({ checkpoint }: { readonly checkpoint: string }) {
  const actions = use(StepActionsContext);
  const [asked, setAsked] = useState<readonly string[]>();
  const [failure, setFailure] = useState<string>();
  if (actions === null) return null;
  const ask = async () => {
    setFailure(undefined);
    const found = await actions.previewUndo(checkpoint);
    if (!found.ok) setFailure(said(found.error));
    else if (found.value.blocked.length > 0) {
      setFailure(
        `Nothing can be undone: changed since Claude left them, or outside the chat's folder: ${found.value.blocked.map(visible).join(", ")}.`,
      );
    } else if (found.value.files.length === 0) {
      setFailure("There is nothing to undo.");
    } else setAsked(found.value.files);
  };
  const run = async () => {
    setAsked(undefined);
    const done = await actions.undo(checkpoint);
    if (!done.ok) setFailure(said(done.error));
  };
  return (
    <div className={styles["stepButtons"]}>
      <button type="button" onClick={() => void ask()}>
        Undo
      </button>
      {failure !== undefined && <span role="alert">{failure}</span>}
      {asked !== undefined && (
        <Dialog
          title="Undo these changes?"
          confirm="Undo changes"
          isEscapable
          onConfirm={() => void run()}
          onCancel={() => {
            setAsked(undefined);
          }}
        >
          <p>
            These files go back to how they were before this answer. A copy of
            their current versions goes to the Recycle Bin first. Changes made
            by commands stay, and Claude is not told.
          </p>
          <ul>
            {asked.map((file) => (
              <li key={file}>{visible(file)}</li>
            ))}
          </ul>
        </Dialog>
      )}
    </div>
  );
}
