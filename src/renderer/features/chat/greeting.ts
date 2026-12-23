/** F24: by the time of day, with a little variety. `pick` chooses the line. */
export function greeting(now: Date, name: string, pick: number): string {
  const hour = now.getHours();
  const time =
    hour < 5
      ? "Up late"
      : hour < 12
        ? "Good morning"
        : hour < 18
          ? "Good afternoon"
          : "Good evening";
  const lines = [time, "Back at it", "Welcome back", time];
  const line = lines[Math.floor(pick * lines.length)] ?? time;
  const who = name.trim();
  return who === "" ? line : `${line}, ${who}`;
}
