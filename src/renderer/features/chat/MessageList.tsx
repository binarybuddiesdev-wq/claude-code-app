import { Announcer } from "./Announcer";
import { answers, blocksOf, withoutAnswered } from "./blocks";
import { ChangedFiles } from "./ChangedFiles";
import { changedFiles, undoStates } from "./changes";
import { StepGroup } from "./StepGroup";
import type { Preferences } from "../../../shared/preferences";
import type { ReadFile } from "../approvals/FileChange";
import type { ApprovalDecision } from "../../../shared/chat";
import { useEffect, useRef, useState } from "react";
import type { ChatStatus, Retry, Scripts } from "../../../shared/chat";
import type { Item } from "../../stores/apply-event";
import type { Copy } from "../../ui/CopyButton";
import { Icon } from "../../ui/icons";
import styles from "./chat.module.css";
import { Message } from "./Message";
import type { SentFileActions } from "./SentFiles";
import { Working } from "./Working";

/** How close to the end still counts as "at the bottom". */
const NEAR_BOTTOM = 40;

export function MessageList(props: {
  readonly items: readonly Item[];
  readonly status: ChatStatus;
  readonly scripts?: Scripts | undefined;
  readonly retry?: Retry | undefined;
  readonly onOpenLink: (url: string) => void;
  readonly onRetry: () => void;
  readonly onEdit: (text: string) => void;
  readonly onCopy: Copy;
  readonly onAnswer: (requestId: string, decision: ApprovalDecision) => void;
  readonly readFile: ReadFile;
  readonly files: SentFileActions;
  readonly scrollsOnSend: boolean;
  /** How much of the work is shown (F26); approvals always are. */
  readonly view: Preferences["transcriptView"];
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const column = useRef<HTMLDivElement>(null);
  const [isFollowing, setFollowing] = useState(true);
  const lastTop = useRef(0);

  const toBottom = () => {
    const element = scroller.current;
    if (element !== null) element.scrollTop = element.scrollHeight;
  };
  // Follows only while the reader is at the bottom (05 §6). It watches sizes, because
  // text, highlighting and window changes all grow the content after React has run.
  useEffect(() => {
    if (!isFollowing) return;
    const observer = new ResizeObserver(toBottom);
    for (const element of [scroller.current, column.current]) {
      if (element !== null) observer.observe(element);
    }
    return () => {
      observer.disconnect();
    };
  }, [isFollowing]);

  const items = withoutAnswered(props.items);
  const shown =
    props.view === "focus"
      ? items.filter((item) => item.kind !== "tool" && item.kind !== "thinking")
      : items;
  // Verbose shows every step, so nothing is folded away in it (F26).
  const blocks =
    props.view === "verbose"
      ? shown.map((item) => ({ id: item.id, item }))
      : blocksOf(shown);
  const ends = answers(items, props.status);

  const oldestOpen = props.items.find(
    (item) => item.kind === "approval" && item.decision === undefined,
  );

  const lastSaid = props.items.findLast((item) => item.kind === "user");
  // A new message of yours brings the end back into view (F13).
  const [seen, setSeen] = useState(lastSaid?.id);
  if (lastSaid?.id !== seen) {
    setSeen(lastSaid?.id);
    if (props.scrollsOnSend) setFollowing(true);
  }
  // Sending again would leave the attached files behind, so it is not offered then.
  const lastReply =
    lastSaid?.kind === "user" && lastSaid.attachments === undefined
      ? props.items.findLast((item) => item.kind === "assistant")
      : undefined;

  const draw = (item: Item) => (
    <Message
      key={item.id}
      isOpen={
        item.kind === "tool"
          ? props.view === "verbose"
          : props.view === "verbose" || props.view === "thinking"
      }
      item={item}
      isActive={item.id === oldestOpen?.id}
      onOpenLink={props.onOpenLink}
      onRetry={props.onRetry}
      canRetry={lastSaid?.kind === "user" && lastSaid.attachments === undefined}
      // Not while a reply is on its way: nothing can be sent then.
      hasActions={ends.has(item.id)}
      isLatest={
        props.status === "idle" &&
        (item.id === lastSaid?.id || item.id === lastReply?.id)
      }
      onEdit={props.onEdit}
      onCopy={props.onCopy}
      onAnswer={props.onAnswer}
      readFile={props.readFile}
      files={props.files}
    />
  );

  const working = (
    <Working
      key="working"
      status={props.status}
      last={shown.at(-1)}
      scripts={props.scripts}
      retry={props.retry}
    />
  );
  // Each answer's files stand at its end, once it is over (F38).
  const changes = changedFiles(props.items);
  const { undone, last: undoable } = undoStates(props.items, changes);
  const said = props.items.flatMap((item) =>
    item.kind === "user" ? [item.id] : [],
  );
  const turnBefore = (id: number) => said[said.indexOf(id) - 1] ?? -1;
  const changesOf = (id: number) => {
    const files = changes.get(id);
    return files === undefined
      ? []
      : [
          <ChangedFiles
            key={`changes-${String(id)}`}
            files={files}
            isUndone={undone.has(id)}
            checkpoint={
              props.status === "idle" && undoable?.turn === id
                ? undoable.checkpoint
                : undefined
            }
          />,
        ];
  };
  const isOver = props.status === "idle" || props.status === "finishing";

  // While a card waits, the line that says so stands above it.
  const isAsking =
    props.status === "waiting_approval" && oldestOpen !== undefined;

  return (
    <div
      className={styles["scroller"]}
      ref={scroller}
      onScroll={({ currentTarget: el }) => {
        const isAtEnd =
          el.scrollHeight - el.scrollTop - el.clientHeight < NEAR_BOTTOM;
        // Only the reader moves up; content that grew before this event does not.
        if (isAtEnd) setFollowing(true);
        else if (el.scrollTop < lastTop.current) setFollowing(false);
        lastTop.current = el.scrollTop;
      }}
    >
      <div
        className={styles["column"]}
        ref={column}
        role="log"
        // Typed-out text would be read piece by piece; the announcer says it once.
        aria-live="off"
      >
        {/* One flat list, so a card is not remounted when the status line moves. */}
        {blocks.flatMap((block) => {
          if (!("item" in block)) {
            return [
              <StepGroup
                key={`run-${String(block.id)}`}
                tools={block.steps.filter((step) => step.kind === "tool")}
              >
                {block.steps.map(draw)}
              </StepGroup>,
            ];
          }
          const { item } = block;
          if (isAsking && item.id === oldestOpen.id) {
            return [working, draw(item)];
          }
          if (item.kind !== "user") return [draw(item)];
          return [...changesOf(turnBefore(item.id)), draw(item)];
        })}
        {isOver && changesOf(said.at(-1) ?? -1)}
        {!isAsking && working}
      </div>
      <Announcer items={props.items} />
      {!isFollowing && (
        <button
          type="button"
          className={
            styles[props.status === "waiting_approval" ? "pill" : "jump"]
          }
          {...(props.status === "waiting_approval"
            ? {}
            : { "aria-label": "Jump to the latest message" })}
          onClick={() => {
            setFollowing(true);
            toBottom();
          }}
        >
          {props.status === "waiting_approval" &&
            (oldestOpen?.kind === "approval" &&
            oldestOpen.questions !== undefined
              ? "Waiting for your answer"
              : "Waiting for your approval")}
          <Icon name="arrowDown" />
        </button>
      )}
    </div>
  );
}
