import { dateTimeOf } from "../../ui/clock";
import { useState, type ReactNode } from "react";
import { ago } from "../chats/ago";
import styles from "./chat.module.css";

/** The row under a message: its buttons, and when it was written (F18). */
export function MessageActions(props: {
  readonly at: string | undefined;
  readonly children: ReactNode;
}) {
  // Read again when pointed at, so "Just now" does not stay for hours.
  const [now, setNow] = useState(() => new Date());
  return (
    <div
      className={styles["actions"]}
      onPointerEnter={() => {
        setNow(new Date());
      }}
    >
      {props.children}
      {props.at !== undefined && (
        <time
          className={styles["time"]}
          dateTime={props.at}
          title={dateTimeOf(new Date(props.at))}
        >
          {ago(props.at, now)}
        </time>
      )}
    </div>
  );
}
