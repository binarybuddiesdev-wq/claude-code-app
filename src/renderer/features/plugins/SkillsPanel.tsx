import { useEffect } from "react";
import { useSelector } from "../../stores/create-store";
import type { SkillsStore } from "../../stores/skills-store";
import { dateTimeOf } from "../../ui/clock";
import { ERROR_MESSAGES } from "../health/error-messages";
import styles from "./skills.module.css";

/** Anthropic's skills on the Plugins page: what is there, and the choice (F40). */
export function SkillsPanel({ store }: { readonly store: SkillsStore }) {
  const status = useSelector(store, (state) => state.status);
  const isBusy = useSelector(store, (state) => state.isBusy);
  const error = useSelector(store, (state) => state.error);
  useEffect(() => {
    store.load(true);
  }, [store]);
  return (
    <section className={styles["panel"]} aria-label="Anthropic's skills">
      <h2>Anthropic&apos;s skills</h2>
      {error !== null && (
        <p role="alert" className={styles["error"]}>
          {ERROR_MESSAGES[error]}
        </p>
      )}
      {status === null && error === null && (
        <p role="status">Asking Claude Code…</p>
      )}
      {status?.isUnreadable === true && (
        <p role="alert" className={styles["error"]}>
          Claude Code could not say which skills there are.
        </p>
      )}
      {status !== null &&
        (status.choice !== "on" || status.isMissing === true) && (
          <div className={styles["group"]}>
            <span>
              Not added
              <small>
                {status.hasGit
                  ? "Claude Code downloads them from github.com/anthropics/skills and updates them once a day."
                  : "Git is needed first: git-scm.com/downloads/win. Then restart the app."}
              </small>
            </span>
            <button
              type="button"
              disabled={isBusy || !status.hasGit}
              onClick={store.setUp}
            >
              {isBusy ? "Adding…" : "Add skills"}
            </button>
          </div>
        )}
      {status?.choice === "on" && (
        <>
          {status.groups.map((group) => (
            <div key={group.id} className={styles["group"]}>
              <span>
                {group.name}
                <small>{group.description}</small>
              </span>
              {group.isInstalled ? (
                <small>
                  {group.isPlain ? "Installed" : "Update it under Plugins"}
                </small>
              ) : (
                <button
                  type="button"
                  aria-label={`Add ${group.name}`}
                  disabled={isBusy}
                  onClick={() => {
                    store.add(group.id);
                  }}
                >
                  Add
                </button>
              )}
            </div>
          ))}
          <div className={styles["group"]}>
            <small>
              {status.updatedAt !== undefined &&
                `Last updated: ${dateTimeOf(new Date(status.updatedAt))}`}
            </small>
            <button type="button" onClick={store.decline}>
              Stop updating
            </button>
          </div>
        </>
      )}
    </section>
  );
}
