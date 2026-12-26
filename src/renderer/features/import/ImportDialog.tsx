import { useEffect, useState } from "react";
import type {
  ImportableSession,
  ImportProgress,
  ImportReport,
} from "../../../shared/ipc";
import type { AppErrorCode } from "../../../shared/errors";
import type { AppStore } from "../../stores/app-store";
import dialog from "../../ui/dialog.module.css";
import { keepFocusInside } from "../../ui/Dialog";
import { ago } from "../chats/ago";
import { ERROR_MESSAGES } from "../health/error-messages";
import styles from "./import.module.css";

type Stage =
  | { readonly kind: "reading" }
  | { readonly kind: "failed"; readonly code: AppErrorCode }
  | { readonly kind: "choosing" }
  | { readonly kind: "importing"; readonly progress: ImportProgress }
  | { readonly kind: "done"; readonly report: ImportReport };

/** The last part of the path; the whole of it shows on hover. */
const nameOf = (folder: string) =>
  folder
    .split(/[\\/]/)
    .filter((part) => part !== "")
    .at(-1) ?? folder;

/** Copies terminal sessions into the app (F34). Nothing is read before it is opened. */
export function ImportDialog(props: {
  readonly sessions: AppStore["sessions"];
  readonly onClose: () => void;
}) {
  const { sessions } = props;
  const [stage, setStage] = useState<Stage>({ kind: "reading" });
  const [found, setFound] = useState<readonly ImportableSession[]>([]);
  const [query, setQuery] = useState("");
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set());

  useEffect(() => {
    void sessions.list().then((listed) => {
      if (!listed.ok) {
        setStage({ kind: "failed", code: listed.error.code });
        return;
      }
      setFound(listed.value);
      setStage({ kind: "choosing" });
    });
    return sessions.onProgress((progress) => {
      setStage({ kind: "importing", progress });
    });
  }, [sessions]);

  const wanted = query.trim().toLowerCase();
  const shown = found.filter((each) =>
    `${each.title}\n${each.folder}`.toLowerCase().includes(wanted),
  );
  const tickable = shown.filter((each) => !each.isTooLarge);
  const isAll =
    tickable.length > 0 && tickable.every((each) => ticked.has(each.sessionId));
  const tick = (ids: readonly string[], isOn: boolean) => {
    const next = new Set(ticked);
    for (const id of ids) {
      if (isOn) next.add(id);
      else next.delete(id);
    }
    setTicked(next);
  };
  const start = () => {
    setStage({ kind: "importing", progress: { done: 1, total: ticked.size } });
    void sessions.import([...ticked]).then((done) => {
      setStage(
        done.ok
          ? { kind: "done", report: done.value }
          : { kind: "failed", code: done.error.code },
      );
    });
  };
  const isImporting = stage.kind === "importing";

  return (
    <div
      className={dialog["backdrop"]}
      onKeyDown={(event) => {
        keepFocusInside(event);
        if (event.key !== "Escape") return;
        // Escape also stops a reply; with a dialog open it must not.
        event.stopPropagation();
        if (!isImporting) props.onClose();
      }}
    >
      <div
        className={`${dialog["dialog"] ?? ""} ${styles["panel"] ?? ""}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="import-title"
      >
        <h2 id="import-title">Import Claude Code sessions</h2>
        {stage.kind === "reading" && <p role="status">Reading sessions…</p>}
        {stage.kind === "failed" && (
          <p role="alert">{ERROR_MESSAGES[stage.code]}</p>
        )}
        {stage.kind === "choosing" &&
          (found.length === 0 ? (
            <p>There are no terminal sessions to import.</p>
          ) : (
            <>
              <input
                type="search"
                aria-label="Search sessions"
                placeholder="Search by title or folder"
                autoFocus
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                }}
              />
              <label className={styles["all"]}>
                <input
                  type="checkbox"
                  checked={isAll}
                  onChange={(event) => {
                    tick(
                      tickable.map((each) => each.sessionId),
                      event.target.checked,
                    );
                  }}
                />
                Select all
              </label>
              <ul className={styles["list"]}>
                {shown.map((each) => (
                  <li key={each.sessionId}>
                    <label>
                      <input
                        type="checkbox"
                        disabled={each.isTooLarge}
                        checked={ticked.has(each.sessionId)}
                        onChange={(event) => {
                          tick([each.sessionId], event.target.checked);
                        }}
                      />
                      <span className={styles["name"]}>{each.title}</span>
                      <span className={styles["detail"]} title={each.folder}>
                        {nameOf(each.folder)}
                      </span>
                      <span className={styles["detail"]}>
                        {each.isTooLarge
                          ? "Too large to import"
                          : ago(each.updatedAt, new Date())}
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
              <p className={styles["hint"]}>
                The app makes its own copy. Your terminal sessions are not
                changed. The first message in an imported chat sends the earlier
                conversation to Claude again, which can use much of your plan's
                limit.
              </p>
            </>
          ))}
        {stage.kind === "importing" && (
          <>
            <progress
              value={stage.progress.done - 1}
              max={stage.progress.total}
              aria-label="Imported"
            />
            <p role="status">
              Importing {stage.progress.done} of {stage.progress.total}
            </p>
          </>
        )}
        {stage.kind === "done" && (
          <>
            <p role="status">
              Imported {stage.report.imported}{" "}
              {stage.report.imported === 1 ? "session" : "sessions"}.
            </p>
            {stage.report.failed.length > 0 && (
              <ul className={styles["list"]}>
                {stage.report.failed.map((each, index) => (
                  <li key={index}>
                    {each.title}: {ERROR_MESSAGES[each.code]}
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
        <div className={dialog["actions"]}>
          {isImporting ? (
            <button type="button" onClick={() => void sessions.cancel()}>
              Cancel
            </button>
          ) : (
            <button type="button" autoFocus onClick={props.onClose}>
              {stage.kind === "done" ? "Done" : "Close"}
            </button>
          )}
          {stage.kind === "choosing" && found.length > 0 && (
            <button type="button" disabled={ticked.size === 0} onClick={start}>
              {ticked.size === 0 ? "Import" : `Import ${String(ticked.size)}`}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
