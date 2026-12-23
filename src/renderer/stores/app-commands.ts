/** Commands the app carries out itself, so what it shows stays true (F23). */
import { EFFORT_LEVELS, type Catalog } from "../../shared/chat";
import type { EffortChoice, ModelChoice } from "../../shared/chat";

export type AppCommand =
  | { readonly kind: "new" | "settings" | "plugins" }
  | { readonly kind: "focus"; readonly isOn: boolean | undefined }
  | { readonly kind: "model"; readonly model: ModelChoice }
  | { readonly kind: "effort"; readonly effort: EffortChoice }
  | { readonly kind: "rename"; readonly title: string };

/** Undefined means the message goes to Claude Code as it is. */
export function appCommand(
  text: string,
  models: Catalog["models"],
): AppCommand | undefined {
  const [, name, rest = ""] = /^\/(\S+)\s*(.*)$/s.exec(text.trim()) ?? [];
  const argument = rest.trim();
  if (name === "clear") return { kind: "new" };
  if (name === "focus" && ["", "on", "off"].includes(argument)) {
    // Without a value it switches over.
    return {
      kind: "focus",
      isOn: argument === "" ? undefined : argument === "on",
    };
  }
  if (name === "rename" && argument !== "") {
    return { kind: "rename", title: argument };
  }
  if (name === "effort") {
    if (argument === "auto") return { kind: "effort", effort: "default" };
    const effort = EFFORT_LEVELS.find((level) => level === argument);
    return effort === undefined ? undefined : { kind: "effort", effort };
  }
  if (name === "model") {
    const wanted = argument.toLowerCase();
    const model = models.find(
      (each) =>
        each.value.toLowerCase() === wanted ||
        each.name.toLowerCase() === wanted,
    );
    return model === undefined
      ? undefined
      : { kind: "model", model: model.value };
  }
  if (argument !== "") return undefined;
  if (name === "usage" || name === "config") return { kind: "settings" };
  if (name === "mcp") return { kind: "plugins" };
  return undefined;
}
