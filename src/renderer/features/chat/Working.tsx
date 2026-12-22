import type { ChatStatus } from "../../../shared/chat";
import type { Item } from "../../stores/apply-event";
import styles from "./chat.module.css";

function label(status: ChatStatus, last: Item | undefined): string {
  if (status === "idle") return "";
  if (status === "waiting_approval") return "Waiting for your approval";
  // Text arriving is its own sign of life.
  if (last?.kind === "assistant" && last.isStreaming) return "";
  if (status === "starting") return "Starting…";
  const isRunning = last?.kind === "tool" && last.result === undefined;
  return isRunning ? "Working…" : "Thinking…";
}

/** The pulsing line under the last message while Claude works (05 §5). */
export function Working(props: {
  readonly status: ChatStatus;
  readonly last: Item | undefined;
}) {
  const text = label(props.status, props.last);
  return text === "" ? null : <div className={styles["working"]}>{text}</div>;
}
