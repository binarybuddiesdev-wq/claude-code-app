import type { ReadFile } from "../approvals/FileChange";
import type { ApprovalDecision } from "../../../shared/chat";
import { memo, useDeferredValue } from "react";
import type { Item } from "../../stores/apply-event";
import { CopyButton, type Copy } from "../../ui/CopyButton";
import { ApprovalCard } from "../approvals/ApprovalCard";
import { QuestionCard } from "../approvals/QuestionCard";
import { ERROR_MESSAGES } from "../health/error-messages";
import { Icon } from "../../ui/icons";
import { MadeFiles } from "./MadeFiles";
import { SentFiles, type SentFileActions } from "./SentFiles";
import { ActivityStep } from "./ActivityStep";
import styles from "./chat.module.css";
import { MessageActions } from "./MessageActions";
import { Markdown } from "./Markdown";
import { useTypewriter } from "./use-typewriter";

// memo: finished messages must not re-render while another one streams (07 §7).
export const Message = memo(function Message(props: {
  readonly item: Item;
  readonly isActive: boolean;
  /** A step or thought starts unfolded in this view. */
  readonly isOpen: boolean;
  readonly onOpenLink: (url: string) => void;
  readonly onRetry: () => void;
  /** The last message can be sent again whole. */
  readonly canRetry: boolean;
  /** A reply that ends an answer, not one between two steps. */
  readonly hasActions: boolean;
  /** It is the latest message of its side, so it can be sent again or changed. */
  readonly isLatest: boolean;
  readonly onEdit: (text: string) => void;
  readonly onCopy: Copy;
  readonly onAnswer: (requestId: string, decision: ApprovalDecision) => void;
  readonly readFile: ReadFile;
  readonly files: SentFileActions;
}) {
  const { item } = props;
  switch (item.kind) {
    case "user":
      return (
        <div className={styles["said"]}>
          <div className={styles["user"]}>
            {item.attachments !== undefined && (
              <SentFiles items={item.attachments} actions={props.files} />
            )}
            {item.text}
          </div>
          <MessageActions at={item.at}>
            {props.isLatest && (
              <button
                type="button"
                className={styles["action"]}
                aria-label="Edit message"
                title="Edit and send as a new message"
                onClick={() => {
                  props.onEdit(item.text);
                }}
              >
                <Icon name="edit" />
              </button>
            )}
            <CopyButton
              text={item.text}
              label="Copy your message"
              onCopy={props.onCopy}
            />
          </MessageActions>
        </div>
      );
    case "assistant":
      return (
        <Reply
          text={item.text}
          isStreaming={item.isStreaming}
          isLive={item.isLive}
          hasActions={props.hasActions}
          at={item.at}
          onSendAgain={props.isLatest ? props.onRetry : undefined}
          onOpenLink={props.onOpenLink}
          onCopy={props.onCopy}
        />
      );
    case "notice":
      return (
        <div className={styles["notice"]}>
          {item.code === undefined ? item.text : ERROR_MESSAGES[item.code]}
          {item.code === "CLAUDE_NOT_LOGGED_IN" && props.canRetry && (
            <button type="button" onClick={props.onRetry}>
              Retry
            </button>
          )}
        </div>
      );
    case "error":
      return <div className={styles["notice"]}>{item.text}</div>;
    case "thinking":
      return (
        <details className={styles["step"]} open={props.isOpen}>
          <summary className={styles["row"]}>
            Thinking
            <Icon name="chevronDown" />
          </summary>
          <div className={styles["panel"]}>
            <pre>{item.text}</pre>
          </div>
        </details>
      );
    case "tool":
      return <ActivityStep item={item} isOpen={props.isOpen} />;
    case "approval":
      // A denied question says so like any other request.
      return item.questions !== undefined && item.decision !== "deny" ? (
        <QuestionCard
          item={item}
          questions={item.questions}
          isActive={props.isActive}
          onAnswer={props.onAnswer}
        />
      ) : (
        <ApprovalCard
          item={item}
          isActive={props.isActive}
          onAnswer={props.onAnswer}
          readFile={props.readFile}
        />
      );
    case "stopped":
      return <div className={styles["muted"]}>Stopped</div>;
    case "files":
      return <MadeFiles items={item.files} actions={props.files} />;
  }
});

function Reply(props: {
  readonly text: string;
  readonly isStreaming: boolean;
  readonly isLive: boolean;
  readonly hasActions: boolean;
  readonly at: string | undefined;
  readonly onSendAgain: (() => void) | undefined;
  readonly onOpenLink: (url: string) => void;
  readonly onCopy: Copy;
}) {
  // A long reply is re-parsed at low priority, so typing stays responsive (05 §8).
  const typed = useTypewriter(props.text, props.isLive);
  const text = useDeferredValue(typed);
  const isWriting = props.isStreaming || typed.length < props.text.length;
  return (
    <div
      className={`${styles[isWriting ? "streaming" : "assistant"] ?? ""} prose`}
    >
      <Markdown
        text={text}
        onOpenLink={props.onOpenLink}
        onCopy={props.onCopy}
      />
      {!isWriting && props.hasActions && (
        <MessageActions at={props.at}>
          <CopyButton
            text={props.text}
            label="Copy message"
            onCopy={props.onCopy}
          />
          {props.onSendAgain !== undefined && (
            <button
              type="button"
              className={styles["action"]}
              aria-label="Send again"
              title="Send your last message again"
              onClick={props.onSendAgain}
            >
              <Icon name="retry" />
            </button>
          )}
        </MessageActions>
      )}
    </div>
  );
}
