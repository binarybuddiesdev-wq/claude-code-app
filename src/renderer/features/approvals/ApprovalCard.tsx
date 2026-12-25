import type { ApprovalDecision } from "../../../shared/chat";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { Item } from "../../stores/apply-event";
import styles from "./approvals.module.css";
import { FileChange, type ReadFile } from "./FileChange";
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
  ExitPlanMode: ["plan"],
};

const TITLES: Readonly<Record<string, string>> = {
  Bash: "Allow Claude to run this command?",
  PowerShell: "Allow Claude to run this command?",
  Write: "Allow Claude to write this file?",
  Edit: "Allow Claude to edit this file?",
  ExitPlanMode: "Allow Claude to carry out this plan?",
};

/** S27: the grant in words; main offers nothing wider than this. */
function alwaysAllowScope(
  toolName: string,
  input: Readonly<Record<string, unknown>>,
): string {
  const url = input["url"];
  if (toolName === "WebFetch" && typeof url === "string" && URL.canParse(url)) {
    return `Always allow stops asking for pages on ${new URL(url).hostname} in this chat.`;
  }
  if (toolName === "WebSearch") {
    return "Always allow stops asking for any web search in this chat.";
  }
  return "Always allow switches this chat to Accept edits: file edits in the folder stop asking.";
}

const asText = (value: unknown) =>
  visible(typeof value === "string" ? value : JSON.stringify(value, null, 2));

export function ApprovalCard(props: {
  readonly item: Approval;
  /** Only the oldest open card can be answered, so none slides under the pointer. */
  readonly isActive: boolean;
  readonly onAnswer: (requestId: string, decision: ApprovalDecision) => void;
  readonly readFile: ReadFile;
  /** A plan is prose, so the chat formats it as it formats a reply. */
  readonly renderMarkdown: (text: string) => ReactNode;
}) {
  const { requestId, toolName, input, decision } = props.item;
  const { isActive } = props;
  const name = visible(toolName);
  const [isReady, setReady] = useState(false);
  const card = useRef<HTMLDivElement>(null);
  const [reason, setReason] = useState<string | null>(null);
  const [isChangeShown, setChangeShown] = useState(false);
  // Stable, so the file is read once.
  const showChange = useCallback(() => {
    setChangeShown(true);
  }, []);
  // The diff reads these as text; anything else is shown as it came (S25).
  const fileTool =
    (toolName === "Write" || toolName === "Edit") &&
    (MAIN_FIELDS[toolName] ?? []).every((key) => typeof input[key] === "string")
      ? toolName
      : undefined;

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
  const rest = Object.entries(input).filter(
    ([key, value]) =>
      !main.includes(key) &&
      // Off is what an edit does anyway; on is shown.
      !(toolName === "Edit" && key === "replace_all" && value === false) &&
      !(toolName === "ExitPlanMode" && key === "planFilePath"),
  );
  // Nothing can be allowed before a write is shown in full (S25).
  const isOpen = isActive && isReady && (fileTool !== "Write" || isChangeShown);
  const deny = () => {
    const text = (reason ?? "").trim();
    props.onAnswer(requestId, {
      behavior: "deny",
      ...(text === "" ? {} : { reason: text }),
    });
  };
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
      {toolName === "ExitPlanMode" && typeof input["plan"] === "string" ? (
        <div className={styles["plan"]}>
          {props.renderMarkdown(visible(input["plan"]))}
        </div>
      ) : fileTool === undefined ? (
        main.map(
          (key) =>
            key in input && (
              <pre key={key} className={styles["block"]}>
                {asText(input[key])}
              </pre>
            ),
        )
      ) : (
        <FileChange
          requestId={requestId}
          toolName={fileTool}
          input={input}
          readFile={props.readFile}
          onReady={showChange}
        />
      )}
      {rest.length > 0 && (
        <pre className={styles["block"]}>
          {asText(Object.fromEntries(rest))}
        </pre>
      )}
      {toolName === "ExitPlanMode" && (
        <p className={styles["note"]}>
          Approving moves this chat to Manual: each change then asks.
        </p>
      )}
      {reason !== null && (
        <input
          type="text"
          aria-label="Reason (optional)"
          placeholder="Tell Claude why (optional)"
          className={styles["reason"]}
          maxLength={2000}
          autoFocus
          value={reason}
          onChange={(event) => {
            setReason(event.target.value);
          }}
          onKeyDown={(event) => {
            if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
            event.preventDefault();
            deny();
          }}
        />
      )}
      {props.item.canAlwaysAllow && (
        <p className={styles["note"]}>{alwaysAllowScope(toolName, input)}</p>
      )}
      <div className={styles["buttons"]}>
        <button
          type="button"
          disabled={!isOpen}
          onClick={() => {
            if (reason === null) setReason("");
            else deny();
          }}
        >
          Deny
        </button>
        {props.item.canAlwaysAllow && (
          <button
            type="button"
            disabled={!isOpen}
            onClick={(event) => {
              if (event.detail === 1) {
                props.onAnswer(requestId, { behavior: "allowAlways" });
              }
            }}
          >
            Always allow in this chat
          </button>
        )}
        <button
          type="button"
          className={styles["allow"]}
          disabled={!isOpen}
          onClick={(event) => {
            // S26: Enter and Space click with no count; a double click counts past 1.
            if (event.detail === 1) {
              props.onAnswer(requestId, { behavior: "allow" });
            }
          }}
        >
          Allow once
        </button>
      </div>
    </div>
  );
}
