import type {
  Answers,
  Attachment,
  ChatEvent,
  ChatStatus,
  Question,
  Retry,
  Scripts,
} from "../../shared/chat";
import type { AppErrorCode } from "../../shared/errors";

export type Item = { readonly id: number } & (
  | {
      readonly kind: "user";
      readonly text: string;
      readonly attachments?: readonly Attachment[];
      readonly at?: string;
      /** Names the files as they were before it, for Undo (F49). */
      readonly checkpoint?: string;
      /** Its answer's file changes were undone. */
      readonly isUndone?: boolean;
    }
  | {
      readonly kind: "assistant";
      readonly messageId: string;
      readonly text: string;
      readonly isStreaming: boolean;
      /** It arrived piece by piece just now, so it is typed out. */
      readonly isLive: boolean;
      readonly at?: string;
    }
  | {
      readonly kind: "notice";
      readonly text: string;
      readonly code?: AppErrorCode;
    }
  | { readonly kind: "error"; readonly text: string }
  | { readonly kind: "stopped" }
  | { readonly kind: "files"; readonly files: readonly Attachment[] }
  | { readonly kind: "thinking"; readonly text: string }
  | {
      readonly kind: "tool";
      readonly toolUseId: string;
      readonly toolName: string;
      readonly input: Readonly<Record<string, unknown>>;
      readonly result?: {
        readonly content: string;
        readonly isError: boolean;
        readonly denied: boolean;
        readonly firstLine?: number;
      };
    }
  | {
      readonly kind: "approval";
      readonly requestId: string;
      readonly toolUseId: string;
      readonly toolName: string;
      readonly input: Readonly<Record<string, unknown>>;
      readonly canAlwaysAllow: boolean;
      readonly decision?: "allow" | "deny";
      /** Set when Claude asks rather than wants to act (F36). */
      readonly questions?: readonly Question[];
      readonly answers?: Answers;
    }
);

export interface ChatView {
  readonly items: readonly Item[];
  readonly status: ChatStatus;
  /** The start-up scripts being waited for (F3). */
  readonly scripts?: Scripts | undefined;
  /** Claude could not be reached; the try under way (F3). */
  readonly retry?: Retry | undefined;
  readonly lastUserText: string;
}

export const emptyChat: ChatView = {
  items: [],
  status: "idle",
  lastUserText: "",
};

type NewItem = Item extends infer Each
  ? Each extends Item
    ? Omit<Each, "id">
    : never
  : never;

/** Items are only ever appended or replaced in place, so the length is a new id. */
function add(view: ChatView, item: NewItem): ChatView {
  return {
    ...view,
    items: [...view.items, { ...item, id: view.items.length }],
  };
}

/** Puts `text` into the streaming reply of this message, or starts one. */
function write(
  view: ChatView,
  messageId: string,
  text: (old: string) => string,
  isStreaming: boolean,
  at?: string,
): ChatView {
  const last = view.items.at(-1);
  if (
    last?.kind !== "assistant" ||
    !last.isStreaming ||
    last.messageId !== messageId
  ) {
    return add(view, {
      kind: "assistant",
      messageId,
      text: text(""),
      isStreaming,
      isLive: isStreaming,
      ...(at === undefined ? {} : { at }),
    });
  }
  const next = {
    ...last,
    text: text(last.text),
    isStreaming,
    ...(at === undefined ? {} : { at }),
  };
  return { ...view, items: [...view.items.slice(0, -1), next] };
}

type TurnEnd = Extract<ChatEvent, { kind: "turn_end" }>;

function endTurn(view: ChatView, event: TurnEnd): ChatView {
  const items = view.items.map((item) =>
    item.kind === "assistant" && item.isStreaming
      ? { ...item, isStreaming: false }
      : item,
  );
  const ended: ChatView = { ...view, items, status: "idle" };
  if (event.outcome === "stopped") return add(ended, { kind: "stopped" });
  const last = items.at(-1);
  // The CLI also sends some errors as the reply itself; once is enough.
  const isExplained =
    (last?.kind === "notice" && last.code !== undefined) ||
    (last?.kind === "assistant" && last.text === event.error);
  return event.outcome === "error" && !isExplained
    ? add(ended, { kind: "error", text: event.error ?? "" })
    : ended;
}

/** Undo takes back that answer and every one after it. */
function undoneFrom(
  items: readonly Item[],
  checkpoint: string,
): readonly Item[] {
  const from = items.findIndex(
    (item) => item.kind === "user" && item.checkpoint === checkpoint,
  );
  return from === -1
    ? items
    : items.map((item, at) =>
        at >= from && item.kind === "user" ? { ...item, isUndone: true } : item,
      );
}

/** The only place that knows how events become what is on screen (07 §7). */
export function applyEvent(view: ChatView, event: ChatEvent): ChatView {
  switch (event.kind) {
    case "user_message":
      return add(
        { ...view, lastUserText: event.text },
        {
          kind: "user",
          text: event.text,
          ...(event.at === undefined ? {} : { at: event.at }),
          ...(event.checkpoint === undefined
            ? {}
            : { checkpoint: event.checkpoint }),
          ...(event.attachments === undefined
            ? {}
            : { attachments: event.attachments }),
        },
      );
    case "assistant_text_delta":
      return write(view, event.messageId, (old) => old + event.text, true);
    case "assistant_text":
      return write(view, event.messageId, () => event.text, false, event.at);
    case "made_files":
      return add(view, { kind: "files", files: event.files });
    // Only Undo's own check reads it, in the main process.
    case "files_left":
      return view;
    case "files_undone":
      return { ...view, items: undoneFrom(view.items, event.checkpoint) };
    // Kept by the store: the limits are the account's, not one chat's.
    case "meter":
      return view;
    case "status":
      return {
        ...view,
        status: event.status,
        scripts: event.scripts,
        retry: event.retry,
      };
    case "turn_end":
      return endTurn(view, event);
    case "notice":
      return add(view, {
        kind: "notice",
        text: event.text,
        ...(event.code === undefined ? {} : { code: event.code }),
      });
    case "approval_request":
      return add(view, {
        kind: "approval",
        requestId: event.requestId,
        toolUseId: event.toolUseId,
        toolName: event.toolName,
        input: event.input,
        canAlwaysAllow: event.canAlwaysAllow,
        ...(event.questions === undefined
          ? {}
          : { questions: event.questions }),
      });
    case "approval_answer":
      return {
        ...view,
        items: view.items.map((item) =>
          item.kind === "approval" && item.requestId === event.requestId
            ? {
                ...item,
                decision: event.decision,
                ...(event.answers === undefined
                  ? {}
                  : { answers: event.answers }),
              }
            : item,
        ),
      };
    case "tool_call":
      return add(view, {
        kind: "tool",
        toolUseId: event.toolUseId,
        toolName: event.toolName,
        input: event.input,
      });
    case "tool_result": {
      const { content, isError, denied, firstLine } = event;
      const place = firstLine === undefined ? {} : { firstLine };
      return {
        ...view,
        items: view.items.map((item) =>
          item.kind === "tool" && item.toolUseId === event.toolUseId
            ? { ...item, result: { content, isError, denied, ...place } }
            : item,
        ),
      };
    }
    case "mode_changed":
      // Not part of the transcript; the store shows it on the mode button.
      return view;
    case "thinking":
      // The CLI may send a block with its text withheld.
      return event.text === ""
        ? view
        : add(view, { kind: "thinking", text: event.text });
  }
}
