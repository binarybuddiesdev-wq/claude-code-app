const relative = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
const date = new Intl.DateTimeFormat("en", { dateStyle: "medium" });
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** "5 minutes ago", "Yesterday", and a date after a month. */
export function ago(iso: string, now: Date): string {
  const then = new Date(iso);
  const passed = now.getTime() - then.getTime();
  if (passed < MINUTE) return "Just now";
  if (passed < HOUR) {
    return relative.format(-Math.floor(passed / MINUTE), "minute");
  }
  if (passed < DAY) return relative.format(-Math.floor(passed / HOUR), "hour");
  if (passed >= 30 * DAY) return date.format(then);
  return capital(relative.format(-Math.floor(passed / DAY), "day"));
}
