import type { Limit } from "../../../shared/chat";
import type { AppStore } from "../../stores/app-store";
import { useSelector } from "../../stores/create-store";
import { dayTimeOf } from "../../ui/clock";
import styles from "./chat.module.css";

/** From here on a figure is marked; the number itself says how close it is. */
const HIGH = 80;

/** Context and plan limits in the line under the box (F39). */
export function UsageMeter({ store }: { readonly store: AppStore }) {
  const limits = useSelector(store, (state) => state.limits);
  const context = useSelector(store, (state) =>
    state.chatId === null ? undefined : state.contexts[state.chatId],
  );
  const now = new Date().getTime();
  // A limit that has reset since it was reported says nothing any more.
  const current = (limit: Limit | undefined) =>
    limit !== undefined && limit.resetsAt * 1000 > now ? limit : undefined;
  const resets = (limit: Limit) =>
    `Resets ${dayTimeOf(new Date(limit.resetsAt * 1000))}`;
  const five = current(limits.fiveHour);
  const week = current(limits.week);
  const figures = [
    context === undefined
      ? undefined
      : {
          name: "Context",
          percent: context,
          hint: "How full this chat's context is",
        },
    five && { name: "5-hour", percent: five.percent, hint: resets(five) },
    week && { name: "Week", percent: week.percent, hint: resets(week) },
  ].filter((figure) => figure !== undefined);
  if (figures.length === 0) return null;
  return (
    <div className={styles["usageMeter"]} role="group" aria-label="Usage">
      {figures.map(({ name, percent, hint }) => (
        <span
          key={name}
          title={hint}
          className={styles[percent >= HIGH ? "usageHigh" : "usage"]}
        >
          {name} {percent}%
        </span>
      ))}
    </div>
  );
}
