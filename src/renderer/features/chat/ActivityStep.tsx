import type { Item } from "../../stores/apply-event";
import { Icon } from "../../ui/icons";
import { visible } from "../approvals/visible";
import styles from "./chat.module.css";
import { toolSummary } from "./tool-summary";

type Tool = Extract<Item, { kind: "tool" }>;

const ICONS = {
  Bash: "terminal",
  PowerShell: "terminal",
  Read: "file",
  Write: "file",
  Edit: "file",
  Grep: "search",
  Glob: "search",
  WebSearch: "search",
} as const;

const isKnown = (name: string): name is keyof typeof ICONS =>
  Object.hasOwn(ICONS, name);

/** One tool run, folded to one row until opened (F3). All of it is plain text. */
export function ActivityStep(props: {
  readonly item: Tool;
  readonly isOpen: boolean;
}) {
  const { item } = props;
  const { result, toolName } = item;
  const isRunning = result === undefined;
  const failure =
    result?.denied === true
      ? "Denied"
      : result?.isError === true
        ? "Failed"
        : undefined;
  return (
    <details className={styles["step"]} open={props.isOpen}>
      <summary className={styles[failure === undefined ? "row" : "failed"]}>
        {isRunning ? (
          <span className={styles["spinner"]} aria-hidden="true" />
        ) : (
          <Icon name={isKnown(toolName) ? ICONS[toolName] : "tool"} />
        )}
        <span className={styles["name"]}>
          {isRunning ? "Running" : "Used"} {visible(toolName)}
        </span>
        <span className={styles["summary"]}>
          {visible(toolSummary(toolName, item.input))}
        </span>
        {failure !== undefined && <span> · {failure}</span>}
        <Icon name="chevronDown" />
      </summary>
      <div className={styles["panel"]}>
        <pre>{visible(JSON.stringify(item.input, null, 2))}</pre>
        {result !== undefined && result.content !== "" && (
          <pre>{visible(result.content)}</pre>
        )}
      </div>
    </details>
  );
}
