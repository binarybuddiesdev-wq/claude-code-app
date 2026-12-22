import { useEffect, useRef, useState } from "react";
import type { Item } from "../../stores/apply-event";
import styles from "./approvals.module.css";
import { visible } from "./visible";

type Approval = Extract<Item, { kind: "approval" }>;

/** S26: long enough that a click already on its way cannot allow anything. */
const DELAY_MS = 500;

/** The fields shown as blocks of their own; every other one is listed under them. */
const MAIN_FIELDS: Readonly<Record<string, readonly string[]>> = {
  Bash: ["command"],
  PowerShell: ["command"],
  Write: ["file_path", "content"],
  Edit: ["file_path", "old_string", "new_string"],
};

const TITLES: Readonly<Record<string, string>> = {
  Bash: "Allow Claude to run this command?",
  PowerShell: "Allow Claude to run this command?",
  Write: "Allow Claude to write this file?",
  Edit: "Allow Claude to edit this file?",
};

const BLOCK_STYLE: Readonly<Record<string, string>> = {
  old_string: "removed",
  new_string: "added",
};

const asText = (value: unknown) =>
  visible(typeof value === "string" ? value : JSON.stringify(value, null, 2));

export function ApprovalCard(props: {
  readonly item: Approval;
  /** Only the oldest open card can be answered, so none slides under the pointer. */
  readonly isActive: boolean;
  readonly onAnswer: (requestId: string, behavior: "allow" | "deny") => void;
}) {
  const { requestId, toolName, input, decision } = props.item;
  const { isActive } = props;
  const name = visible(toolName);
  const [isReady, setReady] = useState(false);
  const card = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isActive || decision !== undefined) return;
    // The card takes focus, never a button (05 §7).
    card.current?.focus();
    const timer = setTimeout(() => {
      setReady(true);
    }, DELAY_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [isActive, decision]);

  if (decision !== undefined) {
    return (
      <div className={styles["answered"]}>
        {decision === "allow" ? "Allowed" : "Denied"}: {name}
      </div>
    );
  }

  const main = Object.hasOwn(MAIN_FIELDS, toolName)
    ? (MAIN_FIELDS[toolName] ?? [])
    : [];
  const rest = Object.entries(input).filter(([key]) => !main.includes(key));
  const title = Object.hasOwn(TITLES, toolName)
    ? TITLES[toolName]
    : `Allow Claude to use ${name}?`;
  return (
    <div
      className={styles["card"]}
      ref={card}
      tabIndex={-1}
      role="group"
      aria-label={title}
    >
      <strong>{title}</strong>
      {/* S25: whole and unshortened. */}
      {main.map(
        (key) =>
          key in input && (
            <pre key={key} className={styles[BLOCK_STYLE[key] ?? "block"]}>
              {asText(input[key])}
            </pre>
          ),
      )}
      {rest.length > 0 && (
        <pre className={styles["block"]}>
          {asText(Object.fromEntries(rest))}
        </pre>
      )}
      <div className={styles["buttons"]}>
        <button
          type="button"
          disabled={!isActive || !isReady}
          onClick={() => {
            props.onAnswer(requestId, "deny");
          }}
        >
          Deny
        </button>
        <button
          type="button"
          className={styles["allow"]}
          disabled={!isActive || !isReady}
          onClick={(event) => {
            // S26: Enter and Space click with no count; a double click counts past 1.
            if (event.detail === 1) props.onAnswer(requestId, "allow");
          }}
        >
          Allow once
        </button>
      </div>
    </div>
  );
}
