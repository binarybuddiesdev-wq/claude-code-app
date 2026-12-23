import type { Usage } from "../../../shared/ipc";
import { dayTimeOf, timeOf } from "../../ui/clock";

const WEEK = 7 * 24 * 60 * 60 * 1000;

/** What a limit is called, when it resets and, for a week, how far in it is. */
export function describe(limit: Usage["limits"][number], now: Date) {
  const name =
    limit.kind === "session"
      ? "Current session"
      : limit.kind === "weekly"
        ? "This week"
        : "Other limit";
  const title = limit.scope === null ? name : `${name} · ${limit.scope}`;
  if (limit.resetsAt === null) {
    return { title, hint: "Starts with your first message", day: undefined };
  }
  const resets = new Date(limit.resetsAt);
  const say = limit.kind === "session" ? timeOf : dayTimeOf;
  const hint = `Resets ${say(resets)}`;
  if (limit.kind !== "weekly") return { title, hint, day: undefined };
  const passed = 1 - (resets.getTime() - now.getTime()) / WEEK;
  const at = Math.min(Math.max(passed, 0), 1);
  const number = Math.min(Math.floor(at * 7) + 1, 7);
  return { title, hint, day: { at: at * 100, number } };
}
