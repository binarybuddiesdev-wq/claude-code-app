/** Times as the app says them: English, on a 12-hour clock. */
const format = (options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-US", { ...options, hour12: true });

const time = format({ hour: "numeric", minute: "2-digit" });
const weekday = format({ weekday: "long" });
const full = format({ dateStyle: "medium", timeStyle: "short" });

export const timeOf = (at: Date): string => time.format(at);
export const dayTimeOf = (at: Date): string =>
  `${weekday.format(at)} ${time.format(at)}`;
export const dateTimeOf = (at: Date): string => full.format(at);
