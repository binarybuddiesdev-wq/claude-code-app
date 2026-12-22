import type { Folder } from "../../../shared/ipc";
import styles from "./folders.module.css";

export function FolderChooser(props: {
  readonly selected: Folder | null;
  readonly recent: readonly Folder[];
  readonly onPick: () => void;
  readonly onSelect: (folder: Folder) => void;
}) {
  return (
    <div className={styles["chooser"]}>
      <button type="button" onClick={props.onPick}>
        Choose folder…
      </button>
      {props.recent.map((folder) => (
        <button
          key={folder.folderId}
          type="button"
          className={styles["chip"]}
          title={folder.path}
          aria-pressed={folder.folderId === props.selected?.folderId}
          onClick={() => {
            props.onSelect(folder);
          }}
        >
          {folder.name}
        </button>
      ))}
    </div>
  );
}
