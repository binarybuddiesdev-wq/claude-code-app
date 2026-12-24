import { useState } from "react";
import type { Item } from "../../stores/apply-event";
import { Icon } from "../../ui/icons";
import { DiffView } from "../approvals/DiffView";
import { visible } from "../approvals/visible";
import styles from "./chat.module.css";
import { lineCounts, stepText } from "./step-text";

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
/** More lines than this wait behind "Show all" (05 §6). */
const LINES = 200;

const isKnown = (name: string): name is keyof typeof ICONS =>
  Object.hasOwn(ICONS, name);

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
        {isRunning ? (
          <span className={styles["spinner"]} aria-hidden="true" />
        ) : (
          <Icon name={isKnown(toolName) ? ICONS[toolName] : "tool"} />
        )}
        <span className={styles["name"]}>{verb}</span>
        <span className={styles["summary"]}>{visible(object)}</span>
        {lines !== undefined && failure === undefined && (
          <span className={styles["lines"]}>
            <span className={styles["plus"]}>+{lines.added}</span>{" "}
            <span className={styles["minus"]}>−{lines.removed}</span>
          </span>
        )}
        {failure !== undefined && <span> · {failure}</span>}
        <Icon name="chevronDown" />
      </summary>
      {/* Drawn only when open: a long chat holds a lot of output. */}
      {isOpen && (
        <div className={styles["panel"]}>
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
  if (toolName === "Edit" && isText(path) && isText(before) && isText(after)) {
    return (
      <>
        <pre>{visible(path)}</pre>
        <DiffView before={before} after={after} firstLine={undefined} />
        {result?.isError === true && <Long text={output} />}
      </>
    );
  }
  if (toolName === "Write" && isText(path) && isText(content)) {
    return (
      <>
        <pre>{visible(path)}</pre>
        <Long text={content} />
        {result?.isError === true && <Long text={output} />}
      </>
    );
  }
  const isCommand = toolName === "Bash" || toolName === "PowerShell";
  return (
    <>
      <pre>
        {visible(
          isCommand && isText(command)
            ? command
            : JSON.stringify(input, null, 2),
        )}
      </pre>
      {output !== "" && <Long text={output} />}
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
