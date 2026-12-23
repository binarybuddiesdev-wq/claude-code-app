import { useEffect } from "react";
import type { Usage } from "../../../shared/ipc";
import type { AppStore } from "../../stores/app-store";
import { useSelector } from "../../stores/create-store";
import { timeOf } from "../../ui/clock";
import { Icon } from "../../ui/icons";
import styles from "./settings.module.css";
import { describe } from "./usage-text";

function Limit(props: {
  readonly limit: Usage["limits"][number];
  readonly now: Date;
}) {
  const { title, hint, day } = describe(props.limit, props.now);
  const percent = Math.round(props.limit.percent);
  return (
    <div className={styles["limit"]}>
      <div>
        <div>{title}</div>
        <small>{hint}</small>
      </div>
      <div className={styles["meter"]}>
        <div
          className={styles["track"]}
          role="progressbar"
          aria-label={title}
          aria-valuenow={percent}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div style={{ width: `${String(Math.min(percent, 100))}%` }} />
        </div>
        {day !== undefined && (
          <>
            <span
              className={styles["now"]}
              style={{ left: `${String(day.at)}%` }}
            />
            <small>{`Now: day ${String(day.number)} of 7`}</small>
          </>
        )}
      </div>
      <span className={styles["percent"]}>{`${String(percent)}%`}</span>
    </div>
  );
}

const updated = (asOf: string, now: Date) =>
  now.getTime() - Date.parse(asOf) < 60_000
    ? "just now"
    : timeOf(new Date(asOf));

/** F25. */
export function UsageSection({ store }: { readonly store: AppStore }) {
  const usage = useSelector(store, (state) => state.usage);
  const isReading = useSelector(store, (state) => state.isReadingUsage);
  useEffect(() => {
    store.loadUsage();
  }, [store]);
  const now = new Date();
  return (
    <>
      <h3>
        Your usage
        {usage?.plan != null && (
          <span className={styles["badge"]}>{usage.plan}</span>
        )}
      </h3>
      {usage === null && isReading && (
        <div role="status" aria-label="Asking Claude Code">
          <div className={styles["skeleton"]} />
          <div className={styles["skeleton"]} />
        </div>
      )}
      {usage?.limits.length === 0 && (
        <p>This sign-in has no plan limits to show.</p>
      )}
      {usage?.limits.map((limit) => (
        <Limit
          key={`${limit.kind} ${limit.scope ?? ""}`}
          limit={limit}
          now={now}
        />
      ))}
      <div className={styles["updated"]}>
        <button
          type="button"
          aria-label="Refresh usage"
          disabled={isReading}
          onClick={store.loadUsage}
        >
          <Icon name="retry" />
        </button>
        {isReading
          ? "Updating…"
          : usage !== null && `Last updated: ${updated(usage.asOf, now)}`}
      </div>
    </>
  );
}
