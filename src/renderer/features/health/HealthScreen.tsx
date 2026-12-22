import styles from "../../app/app.module.css";
import type { AppErrorCode } from "../../../shared/errors";
import { ERROR_MESSAGES } from "./error-messages";

export function HealthScreen(props: {
  readonly code: AppErrorCode;
  readonly onRetry: () => void;
}) {
  return (
    <main className={styles["center"]}>
      <div className={styles["drag"]} />
      <h1>{ERROR_MESSAGES[props.code]}</h1>
      {props.code === "CLAUDE_NOT_FOUND" && (
        <p>
          Install it, then click Retry:{" "}
          <code>https://code.claude.com/docs/en/setup</code>
        </p>
      )}
      <button type="button" onClick={props.onRetry}>
        Retry
      </button>
    </main>
  );
}
