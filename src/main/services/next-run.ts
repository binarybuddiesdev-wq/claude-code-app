import type { ScheduleDraft } from "../../shared/ipc";

/** The first time after `after` that the schedule names, in local time. */
export function nextRun(
  { every, time, weekday }: Pick<ScheduleDraft, "every" | "time" | "weekday">,
  after: Date,
): Date {
  const [hours = 0, minutes = 0] = time.split(":").map(Number);
  const next = new Date(after);
  if (every === "hourly") {
    next.setMinutes(minutes, 0, 0);
    if (next <= after) next.setHours(next.getHours() + 1);
    return next;
  }
  next.setHours(hours, minutes, 0, 0);
  if (every === "weekly") {
    next.setDate(next.getDate() + ((weekday - next.getDay() + 7) % 7));
  }
  if (next <= after) next.setDate(next.getDate() + (every === "daily" ? 1 : 7));
  return next;
}
