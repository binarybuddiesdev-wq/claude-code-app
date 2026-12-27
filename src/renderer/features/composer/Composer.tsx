import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import type {
  Attachment,
  AttachmentPreview as Preview,
} from "../../../shared/chat";
import type { Result } from "../../../shared/errors";
import { Icon } from "../../ui/icons";
import { AttachmentPreview } from "./AttachmentPreview";
import { Attachments } from "./Attachments";
import { CommandMenu, matching, type Command } from "./CommandMenu";
import styles from "./composer.module.css";
import { PlusMenu } from "./PlusMenu";

/** "@" at the start of a word, so an address is left alone. */
const MENTION = /(?:^|\s)@([^\s@"]{0,100})$/;

export function Composer(props: {
  /** Two rows on the new-chat screen, one row inside a chat. */
  readonly layout: "new" | "reply";
  readonly isBusy: boolean;
  /** Messages can be written ahead of the end of the reply (F35). */
  readonly canQueue: boolean;
  readonly attachments: readonly Attachment[];
  readonly onAttach: () => void;
  readonly onPreview: (attachmentId: string) => Promise<Result<Preview>>;
  readonly onSave: (attachmentId: string) => Promise<Result<void>>;
  /** Only before the chat starts, when its folder can still be chosen. */
  readonly onAddFolder: (() => void) | undefined;
  readonly text: string;
  readonly onText: (text: string) => void;
  /** Goes up when a message is put into the box to be changed. */
  readonly edits: number;
  readonly onAddFiles: (files: readonly File[]) => void;
  readonly onRemove: (attachmentId: string) => void;
  readonly onSend: () => void;
  readonly onStop: () => void;
  /** Claude Code's commands and skills (F23); empty until asked for. */
  readonly commands: readonly Command[];
  readonly onSlash: () => void;
  /** Files of the chat's folder that match what follows "@" (F45). */
  readonly files: readonly string[];
  readonly onMention: (query: string) => void;
  /** Installed skills, for the "+" menu; asked for when it opens. */
  readonly skills: readonly Command[];
  /** The "+" menu was opened. */
  readonly onPlus: () => void;
  /** Absent until the chat's own connectors are known. */
  readonly onSwitchConnector:
    ((name: string, isOn: boolean) => void) | undefined;
  readonly connectors: readonly {
    readonly name: string;
    readonly status: string;
  }[];
  readonly isMemoryOn: boolean;
  readonly onMemory: (isOn: boolean) => void;
  readonly onShowPlugins: (() => void) | undefined;
  /** F13: what sends; the other one starts a new line. */
  readonly sendKey: "enter" | "ctrl-enter";
}) {
  const { text, onText, edits } = props;
  const [at, setAt] = useState(0);
  /** The text for which Escape closed the command list. */
  const [closed, setClosed] = useState<string | null>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const [opened, setOpened] = useState<Attachment | null>(null);
  useEffect(() => {
    const area = box.current;
    area?.focus();
    // A box shown with text already in it starts with the cursor before it.
    area?.setSelectionRange(area.value.length, area.value.length);
  }, [edits]);
  const hasContent = text.trim() !== "" || props.attachments.length > 0;
  const isReady = hasContent && (!props.isBusy || props.canQueue);
  const typed = /^\/(\S*)$/.exec(text)?.[1];
  const mention = MENTION.exec(text)?.[1];
  const commands =
    closed === text
      ? []
      : typed !== undefined
        ? matching(props.commands, typed)
        : mention === undefined
          ? []
          : props.files.map((name) => ({ name, description: "" }));
  const chosen = commands[Math.min(at, commands.length - 1)];
  const pick = (name: string) => {
    if (typed === undefined && mention !== undefined) {
      const path = name.includes(" ") ? `"${name}"` : name;
      onText(`${text.slice(0, text.length - mention.length)}${path} `);
    } else onText(`/${name} `);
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
      (event.key === "Enter" &&
        !event.shiftKey &&
        chosen.name !== (typed ?? mention))
    ) {
      pick(chosen.name);
    } else return false;
    event.preventDefault();
    return true;
  };
  const send = () => {
    if (isReady) props.onSend();
  };
  return (
    <div className={styles[props.layout]}>
      {props.attachments.length > 0 && (
        <Attachments
          items={props.attachments}
          onRemove={props.onRemove}
          onOpen={setOpened}
          load={props.onPreview}
        />
      )}
      {opened !== null && (
        <AttachmentPreview
          item={opened}
          load={props.onPreview}
          save={props.onSave}
          onClose={() => {
            setOpened(null);
          }}
        />
      )}
      {chosen !== undefined && (
        <CommandMenu
          commands={commands}
          label={typed === undefined ? "Files" : "Commands"}
          prefix={typed === undefined ? "" : "/"}
          at={commands.indexOf(chosen)}
          opens={props.layout === "new" ? "down" : "up"}
          onPick={pick}
        />
      )}
      <div className={styles["attach"]}>
        <PlusMenu
          opens={props.layout === "new" ? "down" : "up"}
          skills={props.skills}
          connectors={props.connectors}
          onSwitchConnector={props.onSwitchConnector}
          isMemoryOn={props.isMemoryOn}
          onMemory={props.onMemory}
          onOpen={props.onPlus}
          onUpload={props.onAttach}
          onAddFolder={props.onAddFolder}
          onShowPlugins={props.onShowPlugins}
          onSkill={(name) => {
            onText(`/${name} ${text}`);
            box.current?.focus();
          }}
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
          chosen === undefined
            ? undefined
            : `command-${String(commands.indexOf(chosen))}`
        }
        onChange={(event) => {
          const next = event.target.value;
          if (next.startsWith("/")) props.onSlash();
          const asked = MENTION.exec(next)?.[1];
          if (asked !== undefined) props.onMention(asked);
          onText(next);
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
        {props.isBusy && (
          <button
            type="button"
            className={styles["send"]}
            aria-label="Stop"
            title="Stop (Esc)"
            onClick={props.onStop}
          >
            <Icon name="stop" />
          </button>
        )}
        {(!props.isBusy || isReady) && (
          <button
            type="button"
            className={styles["send"]}
            aria-label="Send"
            title={`${props.isBusy ? "Send after this reply" : "Send"} (${props.sendKey === "enter" ? "Enter" : "Ctrl+Enter"})`}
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
