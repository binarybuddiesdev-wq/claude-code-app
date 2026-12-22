import { memo } from "react";
import type { Item } from "../../stores/apply-event";
import { CopyButton, type Copy } from "../../ui/CopyButton";
import { ERROR_MESSAGES } from "../health/error-messages";
import styles from "./chat.module.css";
import { Markdown } from "./Markdown";

// memo: finished messages must not re-render while another one streams (07 §7).
export const Message = memo(function Message(props: {
  readonly item: Item;
  readonly onOpenLink: (url: string) => void;
  readonly onRetry: () => void;
  readonly onCopy: Copy;
}) {
  const { item } = props;
  switch (item.kind) {
    case "user":
      return <div className={styles["user"]}>{item.text}</div>;
    case "assistant":
      return (
        <div className={styles[item.isStreaming ? "streaming" : "assistant"]}>
          <Markdown
            text={item.text}
            onOpenLink={props.onOpenLink}
            onCopy={props.onCopy}
          />
          {!item.isStreaming && (
            <div className={styles["actions"]}>
              <CopyButton
                text={item.text}
                label="Copy message"
                onCopy={props.onCopy}
              />
            </div>
          )}
        </div>
      );
    case "notice":
      return (
        <div className={styles["notice"]}>
          {item.code === undefined ? item.text : ERROR_MESSAGES[item.code]}
          {item.code === "CLAUDE_NOT_LOGGED_IN" && (
            <button type="button" onClick={props.onRetry}>
              Retry
            </button>
          )}
        </div>
      );
    case "error":
      return <div className={styles["notice"]}>{item.text}</div>;
    case "stopped":
      return <div className={styles["muted"]}>Stopped</div>;
  }
});
