import { useState } from "react";
import type { Item } from "../../stores/apply-event";
import { Icon } from "../../ui/icons";
import { visible } from "../approvals/visible";
import { ChangeView } from "./ChangeView";
import styles from "./chat.module.css";
import { LineCounts } from "./LineCounts";
import { changeOf, lineCounts, stepText } from "./step-text";
import { StepButtons } from "./StepButtons";

type Tool = Extract<Item, { kind: "tool" }>;

/** More lines than this wait behind "Show all" (05 §6). */
const LINES = 200;

/** One tool run, folded to one row until opened (F3). All of it is plain text. */
export function ActivityStep(props: {
  readonly item: Tool;
  readonly isOpen: boolean;
}) {
  const { item } = props;
  const { result, toolName } = item;
  const [chosen, setChosen] = useState<boolean>();
  const isOpen = chosen ?? props.isOpen;
  const isRunning = result === undefined;
  const { verb, object } = stepText(toolName, item.input, isRunning);
  const lines = lineCounts(toolName, item.input);
  const failure =
    result?.denied === true
      ? "Denied"
      : result?.isError === true
        ? "Failed"
        : undefined;
  return (
    <details className={styles["step"]} open={isOpen}>
      <summary
        className={styles[failure === undefined ? "row" : "failed"]}
        onClick={(event) => {
          event.preventDefault();
          setChosen(!isOpen);
        }}
      >
        {isRunning && <span className={styles["dots"]} aria-hidden="true" />}
        <span className={styles["verb"]}>{verb}</span>
        <span className={styles["summary"]}>{visible(object)}</span>
        {lines !== undefined && failure === undefined && (
          <LineCounts {...lines} />
        )}
        {failure !== undefined && <span> · {failure}</span>}
        <Icon name="chevronDown" />
      </summary>
      {/* Drawn only when open: a long chat holds a lot of output. */}
      {isOpen && (
        <div className={styles["opened"]}>
          <Details item={item} />
        </div>
      )}
    </details>
  );
}

const isText = (value: unknown): value is string => typeof value === "string";

function Details({ item }: { readonly item: Tool }) {
  const { toolName, input, result } = item;
  const { command, file_path: path } = input;
  // What was changed says more than "the file has been updated"; a failure does not.
  const output = result === undefined ? "" : result.content;
  const failed = result?.isError === true && (
    <div className={styles["panel"]}>
      <Long text={output} />
    </div>
  );
  const change = changeOf(toolName, input);
  if (change !== undefined && isText(path)) {
    return (
      <>
        <div className={styles["fileName"]} title={visible(path)}>
          {visible(path.split(/[\\/]/).at(-1) ?? "")}
        </div>
        <ChangeView
          path={path}
          {...change}
          // A new file's lines are its own; an edit's place is what Claude Code said, if it did.
          firstLine={toolName === "Write" ? 1 : result?.firstLine}
        />
        {failed}
        <StepButtons toolUseId={item.toolUseId} path={path} />
      </>
    );
  }
  const isCommand = toolName === "Bash" || toolName === "PowerShell";
  return (
    <div className={styles["panel"]}>
      <pre>
        {visible(
          isCommand && isText(command)
            ? command
            : JSON.stringify(input, null, 2),
        )}
      </pre>
      {output !== "" && <Long text={output} />}
      {isText(path) && <StepButtons toolUseId={item.toolUseId} path={path} />}
    </div>
  );
}

function Long({ text }: { readonly text: string }) {
  const [isWhole, setWhole] = useState(false);
  const lines = text.split("\n");
  if (isWhole || lines.length <= LINES) return <pre>{visible(text)}</pre>;
  return (
    <>
      <pre>{visible(lines.slice(0, LINES).join("\n"))}</pre>
      <button
        type="button"
        onClick={() => {
          setWhole(true);
        }}
      >
        Show all {lines.length} lines
      </button>
    </>
  );
}
