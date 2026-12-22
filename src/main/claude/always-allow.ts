/** S27: what "Always allow in this chat" may send back, and for which tools. */
import { z } from "zod";

const AcceptEdits = z.object({
  type: z.literal("setMode"),
  mode: z.literal("acceptEdits"),
});
const AllowRules = z.object({
  type: z.literal("addRules"),
  behavior: z.literal("allow"),
  rules: z
    .array(
      z.object({ toolName: z.string(), ruleContent: z.string().optional() }),
    )
    .min(1),
});

export type PermissionUpdate = (
  z.infer<typeof AcceptEdits> | z.infer<typeof AllowRules>
) & { readonly destination: "session" };

type Input = Readonly<Record<string, unknown>>;
type Allows = (suggestion: unknown, input: Input) => PermissionUpdate[];

function host(url: unknown): string | undefined {
  return typeof url === "string" && URL.canParse(url)
    ? new URL(url).hostname
    : undefined;
}

const editMode: Allows = (suggestion) => {
  const parsed = AcceptEdits.safeParse(suggestion);
  return parsed.success ? [{ ...parsed.data, destination: "session" }] : [];
};

/** A rule for this tool whose every entry is scoped exactly as the card says. */
function rulesFor(
  toolName: string,
  content: (input: Input) => string | undefined | null,
): Allows {
  return (suggestion, input) => {
    const parsed = AllowRules.safeParse(suggestion);
    const expected = content(input);
    return parsed.success &&
      expected !== null &&
      parsed.data.rules.every(
        (rule) => rule.toolName === toolName && rule.ruleContent === expected,
      )
      ? [{ ...parsed.data, destination: "session" }]
      : [];
  };
}

// An allow-list: anything else, a command runner above all, is never offered.
const TOOLS: Readonly<Record<string, Allows>> = {
  Edit: editMode,
  Write: editMode,
  NotebookEdit: editMode,
  WebFetch: rulesFor("WebFetch", (input) => {
    const domain = host(input["url"]);
    return domain === undefined ? null : `domain:${domain}`;
  }),
  // The card says every search, so only the unscoped rule.
  WebSearch: rulesFor("WebSearch", () => undefined),
};

/** The suggestions worth sending, all kept to this session; empty means no offer. */
export function sessionUpdates(
  toolName: string,
  input: Input,
  suggestions: readonly unknown[],
): readonly PermissionUpdate[] {
  const allows = Object.hasOwn(TOOLS, toolName) ? TOOLS[toolName] : undefined;
  return suggestions.flatMap((suggestion) => allows?.(suggestion, input) ?? []);
}
