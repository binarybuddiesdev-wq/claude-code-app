import type { ScheduledTask } from "../../../shared/ipc";

export const WEEKDAYS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;

export const REPEAT_LABELS: Readonly<Record<ScheduledTask["every"], string>> = {
  hourly: "Every hour",
  daily: "Every day",
  weekly: "Every week",
};

export function when({ every, time, weekday }: ScheduledTask): string {
  if (every === "hourly") return `Every hour at :${time.slice(3)}`;
  const day = every === "daily" ? "day" : (WEEKDAYS[weekday] ?? "week");
  return `Every ${day} at ${time}`;
}
