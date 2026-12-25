import { useState } from "react";
import type { Item } from "../../stores/apply-event";
import { Icon } from "../../ui/icons";
import { DiffView } from "../approvals/DiffView";
import { visible } from "../approvals/visible";
import styles from "./chat.module.css";
import { LineCounts } from "./LineCounts";
import { lineCounts, stepText } from "./step-text";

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
  const { old_string: before, new_string: after, content } = input;
  // What was changed says more than "the file has been updated"; a failure does not.
  const output = result === undefined ? "" : result.content;
  const failed = result?.isError === true && (
    <div className={styles["panel"]}>
      <Long text={output} />
    </div>
  );
  const change =
    toolName === "Edit" && isText(before) && isText(after)
      ? { before, after }
      : toolName === "Write" && isText(content)
        ? { before: "", after: content }
        : undefined;
  if (change !== undefined && isText(path)) {
    return (
      <>
        <div className={styles["fileName"]} title={visible(path)}>
          {visible(path.split(/[\\/]/).at(-1) ?? "")}
        </div>
        <Change
          path={path}
          {...change}
          // A new file's lines are its own; an edit's place in the file is unknown.
          firstLine={toolName === "Write" ? 1 : undefined}
        />
        {failed}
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
    </div>
  );
}

function Change(props: {
  readonly path: string;
  readonly before: string;
  readonly after: string;
  readonly firstLine: number | undefined;
}) {
  const [isWhole, setWhole] = useState(false);
  const after = props.after.split("\n");
  const isCut = !isWhole && after.length > LINES;
  return (
    <>
      <DiffView
        {...props}
        after={isCut ? after.slice(0, LINES).join("\n") : props.after}
      />
      {isCut && (
        <button
          type="button"
          className={styles["showAll"]}
          onClick={() => {
            setWhole(true);
          }}
        >
          Show all {after.length} lines
        </button>
      )}
    </>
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
