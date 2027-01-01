import type { Account } from "../../shared/ipc";
/**
 * Every CLI message shape and field name (03-CLI-PROTOCOL §4 to §7). Parsing is
 * tolerant: unknown types and extra fields are ignored and nothing throws.
 */
import type { Reported, Usage as PlanUsage } from "../../shared/ipc";
import { z } from "zod";
import {
  EffortLevelSchema,
  type Catalog,
  type ChatEvent,
  type EffortChoice,
  type EffortLevel,
  type Limit,
  type ModelChoice,
  type PermissionMode,
  type Question,
} from "../../shared/chat";
import type { OutgoingMessage } from "../ports";
import type { PermissionUpdate } from "./always-allow";

export type CliMessage =
  | { readonly kind: "init" }
  /** A start-up script of a plugin or the user began, or ended. */
  | { readonly kind: "startup_script"; readonly isDone: boolean }
  | { readonly kind: "answer_complete" }
  /** A request failed and is being sent again. */
  | { readonly kind: "retry"; readonly attempt: number; readonly of: number }
  | { readonly kind: "mode"; readonly mode: PermissionMode }
  | { readonly kind: "thinking" }
  | { readonly kind: "message_start"; readonly messageId: string }
  | { readonly kind: "text_delta"; readonly text: string }
  | {
      readonly kind: "events";
      readonly events: readonly ChatEvent[];
      /** How full the context was for this message. */
      readonly context?: { readonly tokens: number; readonly model: string };
    }
  | { readonly kind: "auth_failed"; readonly text: string }
  | {
      readonly kind: "approval_request";
      readonly requestId: string;
      readonly toolUseId: string;
      readonly toolName: string;
      readonly input: Readonly<Record<string, unknown>>;
      readonly suggestions: readonly unknown[];
      readonly questions?: readonly Question[];
    }
  | { readonly kind: "unsupported_request"; readonly requestId: string }
  | { readonly kind: "control_error"; readonly text: string }
  | {
      readonly kind: "listed";
      readonly requestId: string;
      readonly connectors: Reported["connectors"];
    }
  | {
      readonly kind: "rewound";
      readonly requestId: string;
      readonly files: readonly string[];
      /** Absent when it worked. */
      readonly error?: string;
    }
  | {
      readonly kind: "switched";
      readonly requestId: string;
      /** Absent when the connector was switched. */
      readonly error?: string;
    }
  | {
      readonly kind: "models";
      readonly models: readonly CliModel[];
      /** Skills and commands, from the same reply. */
      readonly skills?: Reported["skills"];
    }
  | {
      readonly kind: "usage";
      readonly plan: PlanUsage["plan"];
      readonly limits: PlanUsage["limits"];
    }
  | {
      readonly kind: "connectors";
      readonly connectors: Reported["connectors"];
    }
  | {
      readonly kind: "applied";
      readonly model: string;
      readonly effort?: EffortLevel;
    }
  | {
      readonly kind: "result";
      readonly isError: boolean;
      readonly isSessionLost: boolean;
      readonly text: string;
      /** Context size by model name, for the usage meter. */
      readonly windows?: Readonly<Record<string, number>>;
    }
  | {
      readonly kind: "limits";
      readonly fiveHour?: Limit;
      readonly week?: Limit;
    }
  /** `label` is a message type, safe to log: it never holds content. */
  | { readonly kind: "ignored"; readonly label: string };

const Envelope = z.object({
  type: z.string(),
  subtype: z.string().optional(),
  parent_tool_use_id: z.string().nullish(),
});
const Block = z.object({ type: z.string() });
const TextBlock = z.object({ type: z.literal("text"), text: z.string() });
const ThinkingBlock = z.object({
  type: z.literal("thinking"),
  thinking: z.string(),
});
const ToolUseBlock = z.object({
  type: z.literal("tool_use"),
  id: z.string(),
  name: z.string(),
  input: z.record(z.string(), z.unknown()),
});
const ToolResultBlock = z.object({
  type: z.literal("tool_result"),
  tool_use_id: z.string(),
  content: z.union([z.string(), z.array(z.unknown())]).optional(),
  is_error: z.boolean().optional(),
});
const Assistant = z.object({
  message: z.object({
    id: z.string(),
    model: z.string().optional(),
    content: z.array(z.unknown()),
  }),
  error: z.string().optional(),
});
const User = z.object({
  message: z.object({
    content: z.union([z.string(), z.array(z.unknown())]),
  }),
  tool_use_result: z.unknown().optional(),
});
/** What Claude Code adds about an Edit; with every match replaced there is no one place. */
const EditDone = z.object({
  oldString: z.string().min(1),
  originalFile: z.string(),
  replaceAll: z.literal(false),
});
const Hook = z.object({ hook_event: z.literal("SessionStart") });
const ApiRetry = z.object({ attempt: z.number(), max_retries: z.number() });
const StreamEvent = z.object({
  event: z.discriminatedUnion("type", [
    z.object({
      type: z.literal("message_delta"),
      delta: z.object({ stop_reason: z.string().nullish() }),
    }),
    z.object({
      type: z.literal("message_start"),
      message: z.object({ id: z.string() }),
    }),
    z.object({
      type: z.literal("content_block_delta"),
      delta: z.object({ type: z.string(), text: z.string().optional() }),
    }),
  ]),
});
const ControlRequest = z.object({
  request_id: z.string(),
  request: z.unknown(),
});
const CanUseTool = z.object({
  subtype: z.literal("can_use_tool"),
  tool_name: z.string(),
  tool_use_id: z.string(),
  input: z.record(z.string(), z.unknown()),
  permission_suggestions: z.array(z.unknown()).optional(),
});
const distinct = (values: readonly string[]) =>
  new Set(values).size === values.length;
// Answers go back by question text, so a repeated one cannot be answered. The sizes keep
// any answer within what the window may send back, and each option within the letters.
const MAX_OPTIONS = 25;
const MAX_LABELS = 5000;
const Questions = z.object({
  questions: z
    .array(
      z.object({
        question: z.string().min(1).max(4000),
        multiSelect: z.boolean().default(false),
        options: z
          .array(
            z.object({
              label: z.string().min(1),
              description: z.string().default(""),
            }),
          )
          .min(1)
          .max(MAX_OPTIONS)
          .refine((options) => distinct(options.map((each) => each.label)))
          .refine(
            (options) =>
              options.map((each) => each.label).join(", ").length <= MAX_LABELS,
          ),
      }),
    )
    .min(1)
    .refine((asked) => distinct(asked.map((each) => each.question))),
});

/** Undefined for any other tool, and for input the question card cannot show. */
function questionsOf(
  toolName: string,
  input: unknown,
): readonly Question[] | undefined {
  if (toolName !== "AskUserQuestion") return undefined;
  return Questions.safeParse(input).data?.questions.map(
    ({ question, multiSelect, options }) => ({
      question,
      isMultiple: multiSelect,
      options,
    }),
  );
}

const ControlResponse = z.object({
  response: z.object({
    subtype: z.string(),
    request_id: z.string().optional(),
    error: z.string().optional(),
    response: z.unknown().optional(),
  }),
});
const effortLevel = (value: unknown) => EffortLevelSchema.safeParse(value).data;
// Only these fields are read; the same reply also holds account details.
const Models = z.object({
  models: z.array(
    z.object({
      value: z.string(),
      resolvedModel: z.string().optional(),
      displayName: z.string(),
      supportedEffortLevels: z.array(z.string()).optional(),
      overflow: z.boolean().optional(),
    }),
  ),
});
const Skills = z.object({
  commands: z.array(
    z.object({ name: z.string(), description: z.string().default("") }),
  ),
});
// Name and state only: the rest can hold a server's connection settings.
const Connectors = z.object({
  mcpServers: z.array(
    z.object({
      name: z.string(),
      status: z.string(),
      scope: z.string().optional(),
    }),
  ),
});
const Applied = z.object({
  applied: z.object({ model: z.string(), effort: z.string().nullish() }),
});
export type CliModel = Catalog["models"][number] & {
  /** The full model name behind an alias. */
  readonly resolved: string | undefined;
};
const Result = z.object({
  is_error: z.boolean(),
  result: z.string().optional(),
  errors: z.array(z.string()).optional(),
  startup_failure_reason: z.string().optional(),
  modelUsage: z
    .record(z.string(), z.object({ contextWindow: z.number().positive() }))
    .optional()
    .catch(undefined),
});

// Seconds; anything past the last date JavaScript holds would break drawing it.
const Window = z.object({
  utilization: z.number(),
  resetsAt: z.number().max(8_640_000_000_000),
});
const RateLimit = z.object({
  rate_limit_info: z.object({
    unifiedWindows: z.object({
      five_hour: Window.optional(),
      seven_day: Window.optional(),
    }),
  }),
});
const TokenUsage = z.object({
  message: z.object({
    model: z.string(),
    usage: z.object({
      input_tokens: z.number(),
      cache_creation_input_tokens: z.number().default(0),
      cache_read_input_tokens: z.number().default(0),
      output_tokens: z.number(),
    }),
  }),
});

export function parseLine(line: string): CliMessage {
  let json: unknown;
  try {
    json = JSON.parse(line);
  } catch {
    // A stray non-JSON line is noise, not a reason to end the chat.
    return ignored("not-json");
  }
  const envelope = Envelope.safeParse(json);
  if (!envelope.success) return ignored("malformed");
  const { type, subtype, parent_tool_use_id: parent } = envelope.data;
  // First release: a sub-agent shows as its Task step only (03 §5).
  if (typeof parent === "string") return ignored("sub-agent");

  switch (type) {
    case "system":
      return parseSystem(subtype, json);
    case "assistant":
      return parseAssistant(json) ?? ignored(type);
    case "user":
      return parseUser(json) ?? ignored(type);
    case "stream_event":
      return parseStream(json);
    case "control_request":
      return parseControlRequest(json) ?? ignored(type);
    case "control_response":
      return parseControlResponse(json);
    case "result":
      return parseResult(json) ?? ignored(type);
    case "rate_limit_event":
      return parseLimits(json) ?? ignored(type);
    default:
      return ignored(type);
  }
}

function ignored(label: string): CliMessage {
  return { kind: "ignored", label };
}

// `default` is the CLI's name for manual. Any other mode is never offered, so ignored.
const Status = z.object({
  permissionMode: z
    .enum(["auto", "default", "acceptEdits", "plan"])
    .transform((mode) => (mode === "default" ? "manual" : mode)),
});

function parseSystem(subtype: string | undefined, json: unknown): CliMessage {
  if (subtype === "init") return { kind: "init" };
  const status = subtype === "status" ? Status.safeParse(json).data : undefined;
  if (status !== undefined) {
    return { kind: "mode", mode: status.permissionMode };
  }
  if (
    (subtype === "hook_started" || subtype === "hook_response") &&
    Hook.safeParse(json).success
  ) {
    return { kind: "startup_script", isDone: subtype === "hook_response" };
  }
  if (subtype === "thinking_tokens") return { kind: "thinking" };
  if (subtype === "api_retry") {
    const retry = ApiRetry.safeParse(json);
    if (retry.success) {
      const { attempt, max_retries: of } = retry.data;
      return { kind: "retry", attempt, of };
    }
  }
  return ignored(`system/${subtype ?? ""}`);
}

function parseAssistant(json: unknown): CliMessage | undefined {
  const parsed = Assistant.safeParse(json);
  if (!parsed.success) return undefined;
  const { message, error } = parsed.data;
  if (error === "authentication_failed") {
    return { kind: "auth_failed", text: joinText(message.content) };
  }
  // A command's own answer is plain lines, not a model's markdown.
  const isCommand = message.model === "<synthetic>";
  const events = message.content
    .flatMap((block) => assistantEvent(message.id, block))
    .map((event) =>
      isCommand && event.kind === "assistant_text"
        ? { ...event, text: keepLines(event.text) }
        : event,
    );
  const context = contextOf(json);
  return { kind: "events", events, ...(context ? { context } : {}) };
}

/** What the last request held in Claude's context; a command's answer holds none. */
function contextOf(json: unknown) {
  const parsed = TokenUsage.safeParse(json);
  if (!parsed.success) return undefined;
  const { model, usage } = parsed.data.message;
  const tokens =
    usage.input_tokens +
    usage.cache_creation_input_tokens +
    usage.cache_read_input_tokens +
    usage.output_tokens;
  return model === "<synthetic>" || tokens === 0
    ? undefined
    : { tokens, model };
}

function parseLimits(json: unknown): CliMessage | undefined {
  const parsed = RateLimit.safeParse(json);
  if (!parsed.success) return undefined;
  const { five_hour: five, seven_day: seven } =
    parsed.data.rate_limit_info.unifiedWindows;
  const limit = ({ utilization, resetsAt }: z.infer<typeof Window>) => ({
    percent: Math.round(utilization * 100),
    resetsAt,
  });
  if (five === undefined && seven === undefined) return undefined;
  return {
    kind: "limits",
    ...(five === undefined ? {} : { fiveHour: limit(five) }),
    ...(seven === undefined ? {} : { week: limit(seven) }),
  };
}

/** A markdown hard break at each line end; table rows are left as they are. */
const keepLines = (text: string): string =>
  text.replace(/(?<![|\n])\n(?![\n|])/g, "  \n");

function assistantEvent(messageId: string, block: unknown): ChatEvent[] {
  const text = TextBlock.safeParse(block);
  if (text.success) {
    return [{ kind: "assistant_text", messageId, text: text.data.text }];
  }
  const thinking = ThinkingBlock.safeParse(block);
  if (thinking.success) {
    return [{ kind: "thinking", text: thinking.data.thinking }];
  }
  const tool = ToolUseBlock.safeParse(block);
  if (tool.success) {
    const { id, name, input } = tool.data;
    return [{ kind: "tool_call", toolUseId: id, toolName: name, input }];
  }
  return [];
}

function parseUser(json: unknown): CliMessage | undefined {
  const parsed = User.safeParse(json);
  if (!parsed.success) return undefined;
  const { content } = parsed.data.message;
  const blocks = typeof content === "string" ? [] : content;
  // `tool_use_result` is about the message, so it is only used when that has one result.
  const results = blocks.filter((b) => ToolResultBlock.safeParse(b).success);
  const firstLine =
    results.length === 1 ? editedLine(parsed.data.tool_use_result) : undefined;
  const events = blocks.flatMap((block): ChatEvent[] => {
    const result = ToolResultBlock.safeParse(block);
    if (!result.success) return [];
    const { data } = result;
    const body = data.content;
    return [
      {
        kind: "tool_result",
        toolUseId: data.tool_use_id,
        content: typeof body === "string" ? body : joinText(body ?? []),
        isError: data.is_error ?? false,
        // The session knows which calls the user denied.
        denied: false,
        ...(firstLine === undefined ? {} : { firstLine }),
      },
    ];
  });
  return { kind: "events", events };
}

/** The line of the file on which an edit's old text began (F38). */
function editedLine(result: unknown): number | undefined {
  const edit = EditDone.safeParse(result);
  if (!edit.success) return undefined;
  const normal = (text: string) => text.replaceAll("\r\n", "\n");
  const file = normal(edit.data.originalFile);
  const at = file.indexOf(normal(edit.data.oldString));
  return at === -1 ? undefined : file.slice(0, at).split("\n").length;
}

/** Text blocks as they are; any other block is named, so nothing vanishes silently. */
function joinText(blocks: readonly unknown[]): string {
  return blocks
    .map((block) => {
      const text = TextBlock.safeParse(block);
      if (text.success) return text.data.text;
      return `[${Block.safeParse(block).data?.type ?? "unknown"}]`;
    })
    .join("\n");
}

function parseStream(json: unknown): CliMessage {
  const parsed = StreamEvent.safeParse(json);
  if (!parsed.success) {
    const type = z.object({ event: Block }).safeParse(json).data?.event.type;
    return ignored(`stream_event/${type ?? ""}`);
  }
  const { event } = parsed.data;
  if (event.type === "message_start") {
    return { kind: "message_start", messageId: event.message.id };
  }
  if (event.type === "message_delta") {
    return event.delta.stop_reason === "end_turn"
      ? { kind: "answer_complete" }
      : ignored("stream_event/message_delta");
  }
  const { type, text } = event.delta;
  if (type === "text_delta" && text !== undefined) {
    return { kind: "text_delta", text };
  }
  return type === "thinking_delta"
    ? { kind: "thinking" }
    : ignored(`stream_event/${type}`);
}

function parseControlRequest(json: unknown): CliMessage | undefined {
  const parsed = ControlRequest.safeParse(json);
  if (!parsed.success) return undefined;
  const requestId = parsed.data.request_id;
  const ask = CanUseTool.safeParse(parsed.data.request);
  // Anything not understood is refused rather than ignored: the CLI waits for an answer.
  if (!ask.success) return { kind: "unsupported_request", requestId };
  const questions = questionsOf(ask.data.tool_name, ask.data.input);
  return {
    kind: "approval_request",
    requestId,
    toolUseId: ask.data.tool_use_id,
    toolName: ask.data.tool_name,
    input: ask.data.input,
    suggestions: ask.data.permission_suggestions ?? [],
    ...(questions === undefined ? {} : { questions }),
  };
}

/** Starts the id of a switch, so that its answer, which says nothing, is known. */
export const SWITCH_ID = "switch-";
/** Starts the id of a session's question, so that each gets its own answer. */
export const LIST_ID = "list-";
/** Starts the id of a rewind of the files (F49). */
export const REWIND_ID = "rewind-";

const Rewound = z.object({
  canRewind: z.boolean(),
  error: z.string().optional(),
  filesChanged: z.array(z.string()).optional(),
  skippedLinks: z.number().optional(),
});

/** The files a rewind changed or would change, or why it cannot. */
function parseRewound(
  requestId: string,
  refusal: string | undefined,
  body: unknown,
): CliMessage {
  const rewound =
    refusal === undefined ? Rewound.safeParse(body).data : undefined;
  // A skipped one was not put back, so the undo is not done.
  return rewound?.canRewind === true && (rewound.skippedLinks ?? 0) === 0
    ? { kind: "rewound", requestId, files: rewound.filesChanged ?? [] }
    : {
        kind: "rewound",
        requestId,
        files: [],
        error: rewound?.error ?? refusal ?? "Request refused",
      };
}

function parseControlResponse(json: unknown): CliMessage {
  const response = ControlResponse.safeParse(json).data?.response;
  const id = response?.request_id;
  if (id?.startsWith(LIST_ID) === true) {
    // Refused or unreadable: no connectors, rather than a wait without end.
    const answer = parseAnswer(response?.response);
    return {
      kind: "listed",
      requestId: id,
      connectors: answer?.kind === "connectors" ? answer.connectors : [],
    };
  }
  if (id?.startsWith(SWITCH_ID) === true) {
    return {
      kind: "switched",
      requestId: id,
      ...(response?.subtype === "success"
        ? {}
        : { error: response?.error ?? "Request refused" }),
    };
  }
  if (id?.startsWith(REWIND_ID) === true) {
    return parseRewound(
      id,
      response?.subtype === "success"
        ? undefined
        : (response?.error ?? "Request refused"),
      response?.response,
    );
  }
  if (response?.subtype === "error") {
    return { kind: "control_error", text: response.error ?? "Request refused" };
  }
  return parseAnswer(response?.response) ?? ignored("control_response");
}

// Only the plan's name and its limits; nothing about the account is read.
const Usage = z.object({
  subscription_type: z.string().nullish(),
  rate_limits: z
    .object({
      limits: z.array(
        z.object({
          group: z.string(),
          percent: z.number(),
          resets_at: z.string().nullish(),
          scope: z
            .object({
              model: z.object({ display_name: z.string().nullish() }).nullish(),
            })
            .nullish(),
        }),
      ),
    })
    .nullable(),
});

function parseUsage(body: unknown): CliMessage | undefined {
  const usage = Usage.safeParse(body).data;
  if (usage === undefined) return undefined;
  return {
    kind: "usage",
    plan: usage.subscription_type ?? null,
    limits: (usage.rate_limits?.limits ?? []).map((limit) => ({
      kind:
        limit.group === "session" || limit.group === "weekly"
          ? limit.group
          : "other",
      scope: limit.scope?.model?.display_name ?? null,
      percent: limit.percent,
      resetsAt: limit.resets_at ?? null,
    })),
  };
}

function parseAnswer(body: unknown): CliMessage | undefined {
  const usage = parseUsage(body);
  if (usage !== undefined) return usage;
  const listed = Models.safeParse(body);
  if (listed.success) {
    const models = listed.data.models
      .filter((model) => model.value !== "default")
      .map((model) => ({
        value: model.value,
        name: model.displayName,
        resolved: model.resolvedModel,
        ...(model.overflow === true ? { isOlder: true } : {}),
        effortLevels: (model.supportedEffortLevels ?? []).flatMap(
          (level) => effortLevel(level) ?? [],
        ),
      }));
    const skills = Skills.safeParse(body).data?.commands;
    return {
      kind: "models",
      models,
      ...(skills === undefined ? {} : { skills }),
    };
  }
  const connectors = Connectors.safeParse(body).data?.mcpServers;
  if (connectors !== undefined) {
    return {
      kind: "connectors",
      connectors: connectors.map(({ name, status, scope }) => ({
        name,
        status,
        // Plugin and claude.ai ones are managed where they come from.
        canRemove: scope === "user" || scope === "local" || scope === "project",
      })),
    };
  }
  const applied = Applied.safeParse(body).data?.applied;
  if (applied === undefined) return undefined;
  const effort = effortLevel(applied.effort);
  return {
    kind: "applied",
    model: applied.model,
    ...(effort === undefined ? {} : { effort }),
  };
}

function parseResult(json: unknown): CliMessage | undefined {
  const parsed = Result.safeParse(json);
  if (!parsed.success) return undefined;
  const { data } = parsed;
  return {
    kind: "result",
    isError: data.is_error,
    isSessionLost: data.startup_failure_reason === "resume_target_not_found",
    text: data.result ?? data.errors?.join("\n") ?? "",
    ...(data.modelUsage === undefined
      ? {}
      : {
          windows: Object.fromEntries(
            Object.entries(data.modelUsage).map(
              ([model, { contextWindow }]) => [model, contextWindow],
            ),
          ),
        }),
  };
}

/** Claude reads copied files with its own tools, from these paths (F7). */
function withFiles({ text, files = [] }: OutgoingMessage): string {
  if (files.length === 0) return text;
  const list = ["Attached files:", ...files].join("\n");
  return text === "" ? list : `${text}\n\n${list}`;
}

export function userMessageLine(message: OutgoingMessage): string {
  const images = message.images.map(({ mediaType, data }) => ({
    type: "image",
    source: { type: "base64", media_type: mediaType, data },
  }));
  return JSON.stringify({
    type: "user",
    ...(message.checkpoint === undefined ? {} : { uuid: message.checkpoint }),
    message: {
      role: "user",
      content: [...images, { type: "text", text: withFiles(message) }],
    },
  });
}

function responseLine(response: Readonly<Record<string, unknown>>): string {
  return JSON.stringify({ type: "control_response", response });
}

/** The input goes back unchanged: what the card showed is what runs (S25). */
export function allowLine(
  requestId: string,
  input: Readonly<Record<string, unknown>>,
  updatedPermissions: readonly PermissionUpdate[] = [],
): string {
  return responseLine({
    subtype: "success",
    request_id: requestId,
    response: {
      behavior: "allow",
      updatedInput: input,
      ...(updatedPermissions.length === 0 ? {} : { updatedPermissions }),
    },
  });
}

export function denyLine(requestId: string, message: string): string {
  return responseLine({
    subtype: "success",
    request_id: requestId,
    response: { behavior: "deny", message },
  });
}

export function unsupportedRequestLine(requestId: string): string {
  return responseLine({
    subtype: "error",
    request_id: requestId,
    error: "Unsupported request",
  });
}

function requestLine(
  requestId: string,
  request: Readonly<Record<string, unknown>>,
): string {
  return JSON.stringify({
    type: "control_request",
    request_id: requestId,
    request,
  });
}

export function rewindLine(
  requestId: string,
  checkpoint: string,
  isDryRun: boolean,
): string {
  return requestLine(requestId, {
    subtype: "rewind_files",
    user_message_id: checkpoint,
    ...(isDryRun ? { dry_run: true } : {}),
  });
}

export function interruptLine(requestId: string): string {
  return requestLine(requestId, { subtype: "interrupt" });
}

export function setModeLine(requestId: string, mode: PermissionMode): string {
  return requestLine(requestId, { subtype: "set_permission_mode", mode });
}

export function setModelLine(requestId: string, model: ModelChoice): string {
  // Leaving the model out asks the CLI for its default.
  return requestLine(requestId, {
    subtype: "set_model",
    ...(model === "default" ? {} : { model }),
  });
}

/**
 * Told to every chat (F41): a search of the whole disk for a library once took five
 * minutes, and a card is shown only for a file in the working folder.
 */
function fileHabits(python: string | undefined): string {
  const first =
    python === undefined
      ? "This is Windows: for these files, first try Python's python-docx, python-pptx, " +
        "openpyxl or reportlab with one import; listing npm's packages is slow here."
      : // Forward slashes work in both shells; `-X utf8` or a script reads files as cp1252.
        `For these files use the Python that comes with this app, "${python.replaceAll("\\", "/")}", ` +
        "run as that path then -X utf8 and your script file (in PowerShell, put & first). " +
        "It has python-docx, python-pptx, openpyxl, XlsxWriter, reportlab, pypdf, Pillow, " +
        "lxml and defusedxml, and no pip. Use it first, also where a skill suggests Node or another " +
        "library, and use the user's own tools for their own projects.";
  return (
    "When asked for a file such as a Word, Excel, PowerPoint or PDF file, save it in the " +
    "working folder. To find a library or program, ask the package tools once; never " +
    "search the whole drive or the user's folders for it. If what is needed is missing, " +
    `say what it is and ask before installing it. ${first} Check a file by reading it ` +
    "back with the same libraries. Do not start Word, Excel or PowerPoint to check or " +
    "render it, which is slow and can leave them running, unless the user asks; the app " +
    "shows the file to the user. Never end or quit an Office program the user has open."
  );
}

export function initializeLine(
  requestId: string,
  instructions?: string,
  python?: string,
): string {
  return requestLine(requestId, {
    subtype: "initialize",
    // The user's own instructions come last, so they win.
    appendSystemPrompt: [fileHabits(python), instructions]
      .filter(Boolean)
      .join("\n\n"),
  });
}

// Only these are picked; the answer also names folders, which are dropped.
const AuthStatus = z.object({
  loggedIn: z.boolean(),
  email: z.string().nullish(),
  orgName: z.string().nullish(),
  orgId: z.string().nullish(),
  subscriptionType: z.string().nullish(),
});

/** The output of `claude auth status`; undefined when it is not that. */
export function parseAccount(output: string): Account | undefined {
  let body: unknown;
  try {
    body = JSON.parse(output);
  } catch {
    return undefined;
  }
  const status = AuthStatus.safeParse(body).data;
  if (status === undefined) return undefined;
  return {
    isSignedIn: status.loggedIn,
    email: status.email ?? null,
    organization: status.orgName ?? null,
    organizationId: status.orgId ?? null,
    plan: status.subscriptionType ?? null,
  };
}

export function usageLine(requestId: string): string {
  return requestLine(requestId, { subtype: "get_usage" });
}

export function mcpStatusLine(requestId: string): string {
  return requestLine(requestId, { subtype: "mcp_status" });
}

export function getSettingsLine(requestId: string): string {
  return requestLine(requestId, { subtype: "get_settings" });
}

export function setEffortLine(requestId: string, effort: EffortChoice): string {
  // Only this one setting, for this process; nothing is written to disk.
  return requestLine(requestId, {
    subtype: "apply_flag_settings",
    settings: { effortLevel: effort === "default" ? null : effort },
  });
}

/** Turns a connector off or on for the process's folder; Claude Code keeps the choice. */
export function toggleConnectorLine(
  requestId: string,
  serverName: string,
  enabled: boolean,
): string {
  return requestLine(requestId, {
    subtype: "mcp_toggle",
    serverName,
    enabled,
  });
}
