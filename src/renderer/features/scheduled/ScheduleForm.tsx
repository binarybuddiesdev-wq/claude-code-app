import { useState } from "react";
import {
  REPEATS,
  type ScheduledTask,
  type ScheduleDraft,
} from "../../../shared/ipc";
import type { FolderActions } from "../folders/folder-actions";
import { FolderField } from "../folders/FolderField";
import { REPEAT_LABELS, WEEKDAYS } from "./words";
import styles from "./scheduled.module.css";

export function ScheduleForm(props: {
  readonly task?: ScheduledTask;
  readonly folders: FolderActions;
  readonly onSave: (draft: ScheduleDraft) => void;
  readonly onCancel: () => void;
}) {
  const { task } = props;
  const [name, setName] = useState(task?.name ?? "");
  const [prompt, setPrompt] = useState(task?.prompt ?? "");
  const [every, setEvery] = useState(task?.every ?? "daily");
  const [time, setTime] = useState(task?.time ?? "09:00");
  const [weekday, setWeekday] = useState(task?.weekday ?? 1);
  const [folder, setFolder] = useState(task?.folder ?? null);
  const isReady = name.trim() !== "" && prompt.trim() !== "" && time !== "";
  return (
    <form
      className={styles["form"]}
      onSubmit={(event) => {
        event.preventDefault();
        if (!isReady) return;
        props.onSave({
          taskId: task?.taskId ?? null,
          name,
          prompt,
          every,
          time,
          weekday,
          folderId: folder?.folderId ?? null,
          isOn: task?.isOn ?? true,
        });
      }}
    >
      <label>
        Name
        <input
          required
          maxLength={100}
          value={name}
          onChange={(event) => {
            setName(event.target.value);
          }}
        />
      </label>
      <label>
        Message to send
        <textarea
          required
          rows={4}
          maxLength={20_000}
          value={prompt}
          onChange={(event) => {
            setPrompt(event.target.value);
          }}
        />
      </label>
      <div className={styles["when"]}>
        <label>
          Repeats
          <select
            value={every}
            onChange={(event) => {
              const chosen = REPEATS.find(
                (each) => each === event.target.value,
              );
              if (chosen !== undefined) setEvery(chosen);
            }}
          >
            {REPEATS.map((each) => (
              <option key={each} value={each}>
                {REPEAT_LABELS[each]}
              </option>
            ))}
          </select>
        </label>
        {every === "weekly" && (
          <label>
            Day
            <select
              value={weekday}
              onChange={(event) => {
                setWeekday(Number(event.target.value));
              }}
            >
              {WEEKDAYS.map((day, index) => (
                <option key={day} value={index}>
                  {day}
                </option>
              ))}
            </select>
          </label>
        )}
        <label>
          {every === "hourly" ? "Minute taken from" : "Time"}
          <input
            type="time"
            required
            value={time}
            onChange={(event) => {
              setTime(event.target.value);
            }}
          />
        </label>
      </div>
      <FolderField
        folder={folder}
        onPick={props.folders.pick}
        onTrust={props.folders.trust}
        onChange={setFolder}
      />
      <div className={styles["actions"]}>
        <button type="button" onClick={props.onCancel}>
          Cancel
        </button>
        <button type="submit" className={styles["primary"]} disabled={!isReady}>
          Save
        </button>
      </div>
    </form>
  );
}
