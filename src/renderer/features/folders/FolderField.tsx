import { useState } from "react";
import type { Folder } from "../../../shared/ipc";
import { Icon } from "../../ui/icons";
import styles from "./folder-field.module.css";
import { TrustDialog } from "./TrustDialog";

/** A form's folder, from the Windows dialog and trusted before it is taken (S29). */
export function FolderField(props: {
  readonly folder: Folder | null;
  readonly onPick: () => Promise<Folder | null>;
  readonly onTrust: (folderId: string) => Promise<Folder | null>;
  readonly onChange: (folder: Folder | null) => void;
}) {
  const { folder } = props;
  const [asked, setAsked] = useState<Folder | null>(null);
  return (
    <div className={styles["folder"]}>
      <button
        type="button"
        onClick={() => {
          void props.onPick().then((picked) => {
            if (picked?.trusted === false) setAsked(picked);
            else if (picked !== null) props.onChange(picked);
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
            props.onChange(null);
          }}
        >
          <Icon name="close" />
        </button>
      )}
      {asked !== null && (
        <TrustDialog
          path={asked.path}
          onTrust={() => {
            setAsked(null);
            void props.onTrust(asked.folderId).then((trusted) => {
              if (trusted !== null) props.onChange(trusted);
            });
          }}
          onCancel={() => {
            setAsked(null);
          }}
        />
      )}
    </div>
  );
}
