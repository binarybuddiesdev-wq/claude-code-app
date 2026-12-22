/** S27: what "Always allow in this chat" may send back, and for which tools. */
import { z } from "zod";

// An allow-list: anything else, a command runner above all, is never offered.
const TOOLS = new Set([
  "Edit",
  "Write",
  "NotebookEdit",
  "WebFetch",
  "WebSearch",
]);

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

/** The suggestions worth sending, all kept to this session; empty means no offer. */
export function sessionUpdates(
  toolName: string,
  suggestions: readonly unknown[],
): readonly PermissionUpdate[] {
  if (!TOOLS.has(toolName)) return [];
  return suggestions.flatMap((suggestion): PermissionUpdate[] => {
    const mode = AcceptEdits.safeParse(suggestion);
    if (mode.success) return [{ ...mode.data, destination: "session" }];
    const rules = AllowRules.safeParse(suggestion);
    return rules.success &&
      rules.data.rules.every((rule) => rule.toolName === toolName)
      ? [{ ...rules.data, destination: "session" }]
      : [];
  });
}
