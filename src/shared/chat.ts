import { z } from "zod";
import { AppErrorCodeSchema } from "./errors";

/** Spec F5. `bypassPermissions` and `dontAsk` are never offered. */
export const PERMISSION_MODES = [
  "auto",
  "manual",
  "acceptEdits",
  "plan",
] as const;
export const PermissionModeSchema = z.enum(PERMISSION_MODES);
export type PermissionMode = z.infer<typeof PermissionModeSchema>;

/** Spec F11. */
export const THEMES = ["system", "light", "dark"] as const;
export const ThemeSchema = z.enum(THEMES);
export type Theme = z.infer<typeof ThemeSchema>;

/** Spec F10. `default` leaves the model to Claude Code. */
export const MODEL_CHOICES = [
  "default",
  "fable",
  "opus",
  "sonnet",
  "haiku",
] as const;
/** An alias, or the full name of an older model. It can never read as a flag. */
export const ModelChoiceSchema = z.union([
  z.enum(MODEL_CHOICES),
  z.string().regex(/^claude-[a-z0-9-]{1,60}$/),
]);
export type ModelChoice = z.infer<typeof ModelChoiceSchema>;

/** Spec F10. `default` leaves the effort to Claude Code. */
export const EFFORT_LEVELS = ["low", "medium", "high", "xhigh", "max"] as const;
export const EffortLevelSchema = z.enum(EFFORT_LEVELS);
export type EffortLevel = z.infer<typeof EffortLevelSchema>;
export const EffortChoiceSchema = z.enum(["default", ...EFFORT_LEVELS]);
export type EffortChoice = z.infer<typeof EffortChoiceSchema>;

/** What this Claude Code offers: names with their versions, and what Default is. */
export interface Catalog {
  readonly models: readonly {
    readonly value: string;
    readonly name: string;
    readonly effortLevels: readonly EffortLevel[];
    /** Listed under "More models". */
    readonly isOlder?: boolean;
  }[];
  readonly defaultModel?: string;
  readonly defaultEffort?: EffortLevel;
  /** For the slash menu (F23). */
  readonly commands?: readonly {
    readonly name: string;
    readonly description: string;
  }[];
}

/** A question Claude asks, with the choices it offers (F36). */
export const QuestionSchema = z.object({
  question: z.string(),
  isMultiple: z.boolean(),
  options: z
    .array(z.object({ label: z.string(), description: z.string() }))
    .readonly(),
});
export type Question = z.infer<typeof QuestionSchema>;

/** By question text. Several choices of one question are joined with a comma. */
const AnswersSchema = z.record(z.string().max(4000), z.string().max(8000));
export type Answers = z.infer<typeof AnswersSchema>;

export const ApprovalDecisionSchema = z.discriminatedUnion("behavior", [
  z
    .object({ behavior: z.literal("answer"), answers: AnswersSchema })
    .readonly(),
  z.object({ behavior: z.literal("allow") }).readonly(),
  z.object({ behavior: z.literal("allowAlways") }).readonly(),
  z
    .object({
      behavior: z.literal("deny"),
      reason: z.string().max(2000).optional(),
    })
    .readonly(),
]);
export type ApprovalDecision = z.infer<typeof ApprovalDecisionSchema>;

/** One attached file, as the window shows it (F7). */
export const AttachmentSchema = z.object({
  attachmentId: z.string(),
  name: z.string(),
  kind: z.enum(["image", "file"]),
  size: z.number(),
  /** For a text file, shown on its tile. */
  lines: z.number().optional(),
  /** A data URL, for images. */
  thumbnail: z.string().optional(),
  /** A click on its tile shows it (F7). */
  isPreviewable: z.boolean().optional(),
});
export type Attachment = z.infer<typeof AttachmentSchema>;

/** Files the window draws itself, from their bytes (S47). */
export type DocumentType = "pdf" | "docx" | "pptx" | "xlsx";

/** What the preview of a chosen file shows. */
export type AttachmentPreview =
  | { readonly kind: "image"; readonly url: string }
  | { readonly kind: "text"; readonly text: string; readonly isCut: boolean }
  | {
      readonly kind: "document";
      readonly type: DocumentType;
      readonly bytes: Uint8Array;
      readonly addedAt: string;
    };

const RetrySchema = z.object({ attempt: z.number(), of: z.number() });
export type Retry = z.infer<typeof RetrySchema>;

const ScriptsSchema = z
  .object({ done: z.number(), total: z.number() })
  .readonly();
export type Scripts = z.infer<typeof ScriptsSchema>;

/** One plan limit as last reported: percent used, and when it resets (epoch seconds). */
const LimitSchema = z
  .object({ percent: z.number(), resetsAt: z.number() })
  .readonly();
export type Limit = z.infer<typeof LimitSchema>;

const ToolInputSchema = z.record(z.string(), z.unknown());

/** The app's own events (02-ARCHITECTURE §6): what the UI renders and the store keeps. */
export const ChatEventSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("user_message"),
    text: z.string(),
    /** When it was said (F18); absent from chats saved before. */
    at: z.string().optional(),
    attachments: z.array(AttachmentSchema).readonly().optional(),
    /** Names the files' state before it, for Undo (F49); absent in incognito. */
    checkpoint: z.string().optional(),
  }),
  z.object({
    kind: z.literal("assistant_text"),
    messageId: z.string(),
    text: z.string(),
    at: z.string().optional(),
  }),
  z.object({
    kind: z.literal("assistant_text_delta"),
    messageId: z.string(),
    text: z.string(),
  }),
  z.object({ kind: z.literal("thinking"), text: z.string() }),
  z.object({
    kind: z.literal("tool_call"),
    toolUseId: z.string(),
    toolName: z.string(),
    input: ToolInputSchema,
  }),
  z.object({
    kind: z.literal("tool_result"),
    toolUseId: z.string(),
    content: z.string(),
    isError: z.boolean(),
    denied: z.boolean(),
    /** The line of the file an edit began on, when Claude Code says it. */
    firstLine: z.number().int().positive().optional(),
  }),
  z.object({
    kind: z.literal("approval_request"),
    requestId: z.string(),
    toolUseId: z.string(),
    toolName: z.string(),
    input: ToolInputSchema,
    canAlwaysAllow: z.boolean(),
    /** Set when Claude asks rather than wants to act. */
    questions: z.array(QuestionSchema).readonly().optional(),
  }),
  z.object({
    kind: z.literal("approval_answer"),
    requestId: z.string(),
    decision: z.enum(["allow", "deny"]),
    reason: z.string().optional(),
    answers: AnswersSchema.optional(),
  }),
  /** The documents an answer made, each kept in the chat's folder (F41). */
  z.object({
    kind: z.literal("made_files"),
    files: z.array(AttachmentSchema).readonly(),
  }),
  /** How the files an answer wrote were left, to undo only untouched ones (F49). */
  z.object({
    kind: z.literal("files_left"),
    checkpoint: z.string(),
    files: z
      .array(z.object({ path: z.string(), sha256: z.string().nullable() }))
      .readonly(),
  }),
  /** The files are as before the message with this checkpoint (F49). */
  z.object({ kind: z.literal("files_undone"), checkpoint: z.string() }),
  z.object({ kind: z.literal("mode_changed"), mode: PermissionModeSchema }),
  z.object({
    kind: z.literal("meter"),
    /** Percent of the model's context that this chat fills (F39). */
    context: z.number().optional(),
    fiveHour: LimitSchema.optional(),
    week: LimitSchema.optional(),
  }),
  z.object({
    kind: z.literal("turn_end"),
    outcome: z.enum(["done", "stopped", "error"]),
    error: z.string().optional(),
  }),
  z.object({
    kind: z.literal("status"),
    status: z.enum([
      "starting",
      "thinking",
      "responding",
      "waiting_approval",
      /** The answer is complete; closing scripts still run. */
      "finishing",
      "idle",
    ]),
    /** While starting: how far the start-up scripts of the user's plugins are. */
    scripts: ScriptsSchema.optional(),
    /** Claude could not be reached and Claude Code is trying again. */
    retry: RetrySchema.optional(),
  }),
  z.object({
    kind: z.literal("notice"),
    text: z.string(),
    code: AppErrorCodeSchema.optional(),
  }),
]);
export type ChatEvent = z.infer<typeof ChatEventSchema>;
export type ChatStatus = Extract<ChatEvent, { kind: "status" }>["status"];
