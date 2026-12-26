import { useEffect } from "react";
import { useSelector } from "../../stores/create-store";
import type { SkillsStore } from "../../stores/skills-store";
import { ERROR_MESSAGES } from "../health/error-messages";
import styles from "./skills.module.css";

const GIT_PAGE = "https://git-scm.com/downloads/win";

/** On the new-chat screen: the first offer, and groups published since (F40). */
export function SkillsOffer(props: {
  readonly store: SkillsStore;
  readonly onOpenLink: (url: string) => void;
}) {
  const { store } = props;
  const status = useSelector(store, (state) => state.status);
  const isBusy = useSelector(store, (state) => state.isBusy);
  const error = useSelector(store, (state) => state.error);
  useEffect(() => {
    store.load();
  }, [store]);
  const failure = error !== null && (
    <p role="alert" className={styles["error"]}>
      {ERROR_MESSAGES[error]}
    </p>
  );
  if (status?.choice === "unasked") {
    return (
      <section className={styles["offer"]} aria-label="Anthropic's skills">
        <p>
          <strong>Add Anthropic&apos;s skills?</strong> They help Claude make
          documents, presentations, spreadsheets and more. Claude Code downloads
          them from github.com/anthropics/skills and, once installed, updates
          them once a day.
        </p>
        {!status.hasGit && (
          <p>
            Git is needed first. Install it, then restart the app.{" "}
            <button
              type="button"
              className={styles["link"]}
              onClick={() => {
                props.onOpenLink(GIT_PAGE);
              }}
            >
              Get Git
            </button>
          </p>
        )}
        {failure}
        <div className={styles["actions"]}>
          <button
            type="button"
            disabled={isBusy || !status.hasGit}
            onClick={store.setUp}
          >
            {isBusy ? "Adding…" : "Add skills"}
          </button>
          <button type="button" onClick={store.decline}>
            Not now
          </button>
        </div>
      </section>
    );
  }
  const fresh = status?.groups.filter((group) => group.isNew) ?? [];
  if (fresh.length === 0) return failure || null;
  return (
    <section className={styles["offer"]} aria-label="Anthropic's skills">
      <p>
        <strong>Anthropic published new skills.</strong>
      </p>
      {fresh.map((group) => (
        <div key={group.id} className={styles["group"]}>
          <span>
            {group.name}
            <small>{group.description}</small>
          </span>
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
        </div>
      ))}
      {failure}
    </section>
  );
}
