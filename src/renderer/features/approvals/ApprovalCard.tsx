import type { ApprovalDecision } from "../../../shared/chat";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Item } from "../../stores/apply-event";
import { AllowMenu } from "./AllowMenu";
import styles from "./approvals.module.css";
import { FileChange, type ReadFile } from "./FileChange";
import { visible } from "./visible";

type Approval = Extract<Item, { kind: "approval" }>;

/** S26: long enough that a click already on its way cannot allow anything. */
const DELAY_MS = 500;

/** The fields shown as blocks of their own; every other one is listed under them. */
const MAIN_FIELDS: Readonly<Record<string, readonly string[]>> = {
  Bash: ["command", "description"],
  PowerShell: ["command", "description"],
  Write: ["file_path", "content"],
  Edit: ["file_path", "old_string", "new_string"],
  ExitPlanMode: ["plan"],
};

const COMMANDS = new Set(["Bash", "PowerShell"]);

/** What is asked, naming the file when there is one. */
function titleOf(
  toolName: string,
  input: Readonly<Record<string, unknown>>,
): string {
  if (COMMANDS.has(toolName)) return "Allow Claude to run this command?";
  if (toolName === "ExitPlanMode") {
    return "Allow Claude to carry out this plan?";
  }
  if (toolName !== "Write" && toolName !== "Edit") {
    return `Allow Claude to use ${visible(toolName)}?`;
  }
  const path = input["file_path"];
  const file =
    typeof path === "string" ? (path.split(/[\\/]/).at(-1) ?? "") : "";
  const verb = toolName === "Write" ? "write" : "edit";
  return `Allow Claude to ${verb} ${file === "" ? "this file" : visible(file)}?`;
}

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
}) {
  const { requestId, toolName, input, decision } = props.item;
  const { isActive } = props;
  const name = visible(toolName);
  const [isReady, setReady] = useState(false);
  const card = useRef<HTMLDivElement>(null);
  const [note, setNote] = useState<string | null>(null);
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

  const isCommand = COMMANDS.has(toolName);
  const description =
    isCommand && typeof input["description"] === "string"
      ? input["description"]
      : undefined;
  const main = Object.hasOwn(MAIN_FIELDS, toolName)
    ? (MAIN_FIELDS[toolName] ?? [])
    : [];
  const rest = Object.entries(input).filter(
    ([key, value]) =>
      !(
        main.includes(key) &&
        // A description that is not text is shown as it came (S25).
        !(key === "description" && description === undefined)
      ) &&
      // Off is what an edit does anyway; on is shown.
      !(toolName === "Edit" && key === "replace_all" && value === false) &&
      !(toolName === "ExitPlanMode" && key === "planFilePath"),
  );
  // Nothing can be allowed before a file's change is shown in full (S25), which
  // also keeps the buttons from moving under the pointer once they work.
  const isOpen =
    isActive && isReady && (fileTool === undefined || isChangeShown);
  const deny = (reason = "") => {
    // Off the button, or Enter would answer a second time before the card goes.
    card.current?.focus();
    const text = reason.trim();
    props.onAnswer(requestId, {
      behavior: "deny",
      ...(text === "" ? {} : { reason: text }),
    });
  };
  const title = titleOf(toolName, input);
  return (
    <div
      className={styles["card"]}
      ref={card}
      tabIndex={-1}
      role="group"
      aria-label={title}
    >
      <div className={styles["header"]}>{title}</div>
      <div className={styles["body"]}>
        {props.item.canAlwaysAllow && (
          <p className={styles["note"]}>{alwaysAllowScope(toolName, input)}</p>
        )}
        {description !== undefined && (
          // Named, so that words of Claude's cannot pass for the app's own.
          <p className={styles["note"]}>Claude: {visible(description)}</p>
        )}
        {/* S25: whole and unshortened. */}
        {fileTool === undefined ? (
          main
            .filter((key) => key !== "description" && key in input)
            .map((key) => (
              <pre
                key={key}
                className={styles[isCommand ? "command" : "block"]}
              >
                {asText(input[key])}
              </pre>
            ))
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
        {note === null ? (
          <div className={styles["buttons"]}>
            <button
              type="button"
              disabled={!isOpen}
              onClick={() => {
                setNote("");
              }}
            >
              Add note
            </button>
            <button
              type="button"
              disabled={!isOpen}
              onClick={() => {
                deny();
              }}
            >
              Deny
            </button>
            <span className={styles["split"]}>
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
              {props.item.canAlwaysAllow && (
                <AllowMenu
                  isDisabled={!isOpen}
                  onAlways={() => {
                    props.onAnswer(requestId, { behavior: "allowAlways" });
                  }}
                />
              )}
            </span>
          </div>
        ) : (
          <>
            <input
              type="text"
              aria-label="Tell Claude what to do instead"
              placeholder="Tell Claude what to do instead"
              className={styles["reason"]}
              maxLength={2000}
              autoFocus
              value={note}
              onChange={(event) => {
                setNote(event.target.value);
              }}
              onKeyDown={(event) => {
                if (event.key !== "Enter" || event.nativeEvent.isComposing) {
                  return;
                }
                event.preventDefault();
                if (note.trim() !== "") deny(note);
              }}
            />
            <div className={styles["buttons"]}>
              <button
                type="button"
                onClick={() => {
                  setNote(null);
                }}
              >
                Back
              </button>
              <button
                type="button"
                disabled={note.trim() === ""}
                onClick={() => {
                  deny(note);
                }}
              >
                Deny and send
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
