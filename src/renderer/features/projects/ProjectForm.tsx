import { useState } from "react";
import type { Project, ProjectDraft } from "../../../shared/ipc";
import { FolderField } from "../folders/FolderField";
import type { FolderActions } from "../folders/folder-actions";
import styles from "./projects.module.css";

/** Name, folder and instructions of a new or an existing project. */
export function ProjectForm(props: {
  readonly project?: Project;
  readonly submit: string;
  readonly folders: FolderActions;
  readonly onSave: (draft: ProjectDraft) => void;
  readonly onCancel?: () => void;
}) {
  const [name, setName] = useState(props.project?.name ?? "");
  const [folder, setFolder] = useState(props.project?.folder ?? null);
  const [instructions, setInstructions] = useState(
    props.project?.instructions ?? "",
  );
  return (
    <form
      className={styles["form"]}
      onSubmit={(event) => {
        event.preventDefault();
        if (name.trim() === "") return;
        props.onSave({
          projectId: props.project?.projectId ?? null,
          name,
          instructions,
          folderId: folder?.folderId ?? null,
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
        Instructions for every chat in this project
        <textarea
          rows={6}
          maxLength={20_000}
          value={instructions}
          onChange={(event) => {
            setInstructions(event.target.value);
          }}
        />
      </label>
      <FolderField
        folder={folder}
        onPick={props.folders.pick}
        onTrust={props.folders.trust}
        onChange={setFolder}
      />
      <div className={styles["actions"]}>
        {props.onCancel !== undefined && (
          <button type="button" onClick={props.onCancel}>
            Cancel
          </button>
        )}
        <button
          type="submit"
          className={styles["primary"]}
          disabled={name.trim() === ""}
        >
          {props.submit}
        </button>
      </div>
    </form>
  );
}
