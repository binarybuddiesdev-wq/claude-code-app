import { useState } from "react";
import { Icon } from "../../ui/icons";
import styles from "./composer.module.css";

export function Composer(props: {
  /** Two rows on the new-chat screen, one row inside a chat. */
  readonly layout: "new" | "reply";
  readonly canSend: boolean;
  readonly isBusy: boolean;
  readonly onSend: (text: string) => void;
  readonly onStop: () => void;
}) {
  const [text, setText] = useState("");
  const isReady = props.canSend && !props.isBusy && text.trim() !== "";
  const send = () => {
    if (!isReady) return;
    props.onSend(text);
    setText("");
  };
  return (
    <div className={styles[props.layout]}>
      <textarea
        aria-label="Message"
        rows={1}
        autoFocus
        placeholder={
          props.layout === "new" ? "How can I help you today?" : "Reply…"
        }
        value={text}
        onChange={(event) => {
          setText(event.target.value);
        }}
        onKeyDown={(event) => {
          // Enter while an input method is composing picks a word; it does not send.
          if (event.key !== "Enter" || event.shiftKey) return;
          if (event.nativeEvent.isComposing) return;
          event.preventDefault();
          send();
        }}
      />
      <div className={styles["buttons"]}>
        {props.isBusy ? (
          <button
            type="button"
            className={styles["send"]}
            aria-label="Stop"
            title="Stop (Esc)"
            onClick={props.onStop}
          >
            <Icon name="stop" />
          </button>
        ) : (
          <button
            type="button"
            className={styles["send"]}
            aria-label="Send"
            title="Send (Enter)"
            disabled={!isReady}
            onClick={send}
          >
            <Icon name="arrowUp" />
          </button>
        )}
      </div>
    </div>
  );
}
