import { useState } from "react";
import type { ScheduledTask, ScheduleDraft } from "../../../shared/ipc";
import { Dialog } from "../../ui/Dialog";
import type { FolderActions } from "../folders/folder-actions";
import { ERROR_MESSAGES } from "../health/error-messages";
import { ScheduleForm } from "./ScheduleForm";
import { when } from "./words";
import styles from "./scheduled.module.css";

const draftOf = (task: ScheduledTask, isOn: boolean): ScheduleDraft => ({
  taskId: task.taskId,
  name: task.name,
  prompt: task.prompt,
  every: task.every,
  time: task.time,
  weekday: task.weekday,
  folderId: task.folder?.folderId ?? null,
  isOn,
});

const NEXT_TIME = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeStyle: "short",
});

/** F21. */
export function ScheduledPage(props: {
  readonly tasks: readonly ScheduledTask[];
  readonly folders: FolderActions;
  readonly onSave: (draft: ScheduleDraft) => Promise<boolean>;
  readonly onRun: (taskId: string) => void;
  readonly onDelete: (taskId: string) => void;
}) {
  /** A task being changed, "new" for one being added, else null. */
  const [editing, setEditing] = useState<ScheduledTask | "new" | null>(null);
  const [doomed, setDoomed] = useState<ScheduledTask | null>(null);
  return (
    <main className={styles["page"]} data-scroll>
      <div className={styles["column"]}>
        <div className={styles["heading"]}>
          <h1>Scheduled</h1>
          {editing === null && (
            <button
              type="button"
              className={styles["primary"]}
              onClick={() => {
                setEditing("new");
              }}
            >
              New task
            </button>
          )}
        </div>
        <p className={styles["note"]}>
          Tasks run only while this app is open. A request for approval waits
          for you in the task's chat.
        </p>
        {editing !== null && (
          <ScheduleForm
            key={editing === "new" ? "new" : editing.taskId}
            {...(editing === "new" ? {} : { task: editing })}
            folders={props.folders}
            onSave={(draft) => {
              void props.onSave(draft).then((isSaved) => {
                if (isSaved) setEditing(null);
              });
            }}
            onCancel={() => {
              setEditing(null);
            }}
          />
        )}
        <ul className={styles["rows"]}>
          {props.tasks.map((task) => (
            <li key={task.taskId}>
              <input
                type="checkbox"
                role="switch"
                aria-label={`${task.name} is on`}
                checked={task.isOn}
                onChange={(event) => {
                  void props.onSave(draftOf(task, event.target.checked));
                }}
              />
              <div>
                <strong>{task.name}</strong>
                <span>
                  {when(task)}
                  {task.isOn &&
                    ` · next ${NEXT_TIME.format(new Date(task.nextRunAt))}`}
                </span>
                {task.lastError !== null && (
                  <em>{ERROR_MESSAGES[task.lastError]}</em>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  props.onRun(task.taskId);
                }}
              >
                Run now
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditing(task);
                }}
              >
                Edit
              </button>
              <button
                type="button"
                onClick={() => {
                  setDoomed(task);
                }}
              >
                Delete
              </button>
            </li>
          ))}
        </ul>
        {props.tasks.length === 0 && editing === null && (
          <p className={styles["empty"]}>No scheduled tasks</p>
        )}
      </div>
      {doomed !== null && (
        <Dialog
          title="Delete task?"
          confirm="Delete"
          isEscapable
          onConfirm={() => {
            props.onDelete(doomed.taskId);
            setDoomed(null);
          }}
          onCancel={() => {
            setDoomed(null);
          }}
        >
          <p>{doomed.name} will not run again. Its chats are kept.</p>
        </Dialog>
      )}
    </main>
  );
}
