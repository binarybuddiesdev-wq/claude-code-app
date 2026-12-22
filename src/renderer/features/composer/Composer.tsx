import { useState } from "react";
import styles from "./composer.module.css";

export function Composer(props: {
  readonly canSend: boolean;
  readonly isBusy: boolean;
  readonly placeholder: string;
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
    <div className={styles["composer"]}>
      <textarea
        aria-label="Message"
        rows={1}
        placeholder={props.placeholder}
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
      {props.isBusy ? (
        <button type="button" aria-label="Stop" onClick={props.onStop}>
          ■
        </button>
      ) : (
        <button
          type="button"
          aria-label="Send"
          disabled={!isReady}
          onClick={send}
        >
          ↑
        </button>
      )}
    </div>
  );
}
