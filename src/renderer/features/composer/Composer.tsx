import { useEffect, useRef, useState } from "react";
import type { Attachment } from "../../../shared/chat";
import { Icon } from "../../ui/icons";
import { Menu } from "../../ui/Menu";
import { Attachments } from "./Attachments";
import styles from "./composer.module.css";

export function Composer(props: {
  /** Two rows on the new-chat screen, one row inside a chat. */
  readonly layout: "new" | "reply";
  readonly isBusy: boolean;
  readonly attachments: readonly Attachment[];
  readonly onAttach: () => void;
  /** Only before the chat starts, when its folder can still be chosen. */
  readonly onAddFolder: (() => void) | undefined;
  /** A message to change; a new `id` replaces what is in the box. */
  readonly draft: { readonly id: number; readonly text: string } | null;
  readonly onAddFiles: (files: readonly File[]) => void;
  readonly onRemove: (attachmentId: string) => void;
  readonly onSend: (text: string) => void;
  readonly onStop: () => void;
}) {
  const [text, setText] = useState("");
  const [taken, setTaken] = useState(props.draft?.id);
  if (props.draft !== null && props.draft.id !== taken) {
    setTaken(props.draft.id);
    setText(props.draft.text);
  }
  const box = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    box.current?.focus();
  }, [taken]);
  const hasContent = text.trim() !== "" || props.attachments.length > 0;
  const isReady = !props.isBusy && hasContent;
  const send = () => {
    if (!isReady) return;
    props.onSend(text);
    setText("");
  };
  return (
    <div className={styles[props.layout]}>
      {props.attachments.length > 0 && (
        <Attachments items={props.attachments} onRemove={props.onRemove} />
      )}
      <div className={styles["attach"]}>
        <Menu
          label="Add files or folder"
          buttonLabel="Add files or folder"
          button={<Icon name="plus" />}
          opens={props.layout === "new" ? "down" : "up"}
          items={[
            {
              id: "upload",
              label: "Upload (Ctrl+U)",
              icon: <Icon name="arrowUp" />,
              isAction: true,
              onSelect: props.onAttach,
            },
            ...(props.onAddFolder === undefined
              ? []
              : [
                  {
                    id: "folder",
                    label: "Add folder…",
                    icon: <Icon name="folder" />,
                    isAction: true,
                    onSelect: props.onAddFolder,
                  },
                ]),
          ]}
        />
      </div>
      <textarea
        ref={box}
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
        onPaste={(event) => {
          const files = [...event.clipboardData.files];
          if (files.length === 0) return;
          event.preventDefault();
          props.onAddFiles(files);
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
