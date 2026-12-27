import { use, useState } from "react";
import { ERROR_MESSAGES } from "../health/error-messages";
import styles from "./chat.module.css";
import { StepActionsContext } from "./step-actions";

/** What can be done with the file a step worked on (F46). */
export function StepButtons(props: {
  readonly toolUseId: string;
  readonly path: string;
}) {
  const { toolUseId, path } = props;
  const actions = use(StepActionsContext);
  const [failure, setFailure] = useState<string>();
  if (actions === null) return null;
  return (
    <div className={styles["stepButtons"]}>
      <button
        type="button"
        onClick={() => {
          actions.show(toolUseId, path);
        }}
      >
        Open
      </button>
      <button
        type="button"
        onClick={() =>
          void actions.openInEditor(toolUseId).then((done) => {
            if (done.ok) setFailure(undefined);
            else if (done.error.code === "FILE_GONE") {
              setFailure(ERROR_MESSAGES.FILE_GONE);
            } else setFailure("This file cannot be opened from here.");
          })
        }
      >
        Open in editor
      </button>
      {failure !== undefined && <span role="alert">{failure}</span>}
    </div>
  );
}
