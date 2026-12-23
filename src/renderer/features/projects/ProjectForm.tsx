import { useState } from "react";
import type { Folder, Project, ProjectDraft } from "../../../shared/ipc";
import { Icon } from "../../ui/icons";
import styles from "./projects.module.css";

/** Name, folder and instructions of a new or an existing project. */
export function ProjectForm(props: {
  readonly project?: Project;
  readonly submit: string;
  readonly onPickFolder: () => Promise<Folder | null>;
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
      <div className={styles["folder"]}>
        <button
          type="button"
          onClick={() => {
            void props.onPickFolder().then((picked) => {
              if (picked !== null) setFolder(picked);
            });
          }}
        >
          <Icon name="folder" />
          {folder === null ? "Choose folder" : "Change folder"}
        </button>
        <span title={folder?.path}>{folder?.path ?? "No folder"}</span>
        {folder !== null && (
          <button
            type="button"
            aria-label="Remove folder"
            onClick={() => {
              setFolder(null);
            }}
          >
            <Icon name="close" />
          </button>
        )}
      </div>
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
