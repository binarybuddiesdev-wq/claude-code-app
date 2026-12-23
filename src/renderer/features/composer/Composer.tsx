import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import type { Attachment } from "../../../shared/chat";
import { Icon } from "../../ui/icons";
import { Menu } from "../../ui/Menu";
import { Attachments } from "./Attachments";
import { CommandMenu, matching, type Command } from "./CommandMenu";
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
  /** Claude Code's commands and skills (F23); empty until asked for. */
  readonly commands: readonly Command[];
  readonly onSlash: () => void;
  /** F13: what sends; the other one starts a new line. */
  readonly sendKey: "enter" | "ctrl-enter";
}) {
  const [text, setText] = useState("");
  const [taken, setTaken] = useState(props.draft?.id);
  if (props.draft !== null && props.draft.id !== taken) {
    setTaken(props.draft.id);
    setText(props.draft.text);
  }
  const [at, setAt] = useState(0);
  /** The text for which Escape closed the command list. */
  const [closed, setClosed] = useState<string | null>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    box.current?.focus();
  }, [taken]);
  const hasContent = text.trim() !== "" || props.attachments.length > 0;
  const isReady = !props.isBusy && hasContent;
  const typed = /^\/(\S*)$/.exec(text)?.[1];
  const commands =
    typed === undefined || closed === text
      ? []
      : matching(props.commands, typed);
  const chosen = commands[Math.min(at, commands.length - 1)];
  const pick = (name: string) => {
    setText(`/${name} `);
    box.current?.focus();
  };
  /** True when the key belonged to the command list. */
  const steer = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (chosen === undefined) return false;
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (step !== undefined) {
      setAt(
        (commands.indexOf(chosen) + step + commands.length) % commands.length,
      );
    } else if (event.key === "Escape") {
      // It must not also stop the reply.
      event.stopPropagation();
      setClosed(text);
    } else if (
      // A command typed in full is sent by Enter.
      event.key === "Tab" ||
      (event.key === "Enter" && !event.shiftKey && chosen.name !== typed)
    ) {
      pick(chosen.name);
    } else return false;
    event.preventDefault();
    return true;
  };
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
      {chosen !== undefined && (
        <CommandMenu
          commands={commands}
          at={commands.indexOf(chosen)}
          opens={props.layout === "new" ? "down" : "up"}
          onPick={pick}
        />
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
        aria-controls={chosen === undefined ? undefined : "commands"}
        aria-activedescendant={
          chosen === undefined ? undefined : `command-${chosen.name}`
        }
        onChange={(event) => {
          const next = event.target.value;
          if (next.startsWith("/")) props.onSlash();
          setText(next);
          setAt(0);
        }}
        onPaste={(event) => {
          const files = [...event.clipboardData.files];
          if (files.length === 0) return;
          event.preventDefault();
          props.onAddFiles(files);
        }}
        onKeyDown={(event) => {
          if (steer(event)) return;
          // Enter while an input method is composing picks a word; it does not send.
          if (event.key !== "Enter" || event.shiftKey) return;
          if (event.nativeEvent.isComposing) return;
          if (props.sendKey === "ctrl-enter" && !event.ctrlKey) return;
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
            title={
              props.sendKey === "enter" ? "Send (Enter)" : "Send (Ctrl+Enter)"
            }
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
