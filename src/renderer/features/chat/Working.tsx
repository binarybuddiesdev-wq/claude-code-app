import type { ChatStatus, Retry, Scripts } from "../../../shared/chat";
import type { Item } from "../../stores/apply-event";
import styles from "./chat.module.css";

function label(
  status: ChatStatus,
  last: Item | undefined,
  scripts: Scripts | undefined,
  retry: Retry | undefined,
): string {
  if (status === "idle") return "";
  if (status === "waiting_approval") return "Needs your input";
  if (retry !== undefined) {
    return `Can’t get an answer from Claude. Retrying, attempt ${String(retry.attempt)} of ${String(retry.of)}…`;
  }
  // Text arriving is its own sign of life.
  if (last?.kind === "assistant" && last.isStreaming) return "";
  if (status === "finishing") return "Finishing…";
  if (status === "starting") {
    return scripts === undefined
      ? "Starting…"
      : `Starting… your plugins' start-up scripts, ${String(scripts.done)} of ${String(scripts.total)} done`;
  }
  const isRunning = last?.kind === "tool" && last.result === undefined;
  return isRunning ? "Working…" : "Thinking…";
}

/** The pulsing line under the last message while Claude works (05 §5). */
export function Working(props: {
  readonly status: ChatStatus;
  readonly last: Item | undefined;
  readonly scripts?: Scripts | undefined;
  readonly retry?: Retry | undefined;
}) {
  const text = label(props.status, props.last, props.scripts, props.retry);
  if (text === "") return null;
  const look = props.status === "waiting_approval" ? "needsInput" : "working";
  return <div className={styles[look]}>{text}</div>;
}
