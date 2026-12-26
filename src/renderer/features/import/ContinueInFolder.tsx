import { useState } from "react";
import type { Folder } from "../../../shared/ipc";
import { TrustDialog } from "../folders/TrustDialog";
import styles from "./import.module.css";

/** Stands for the message box until an imported chat has a trusted folder (F34, S29). */
export function ContinueInFolder(props: {
  readonly wantedFolder: string;
  readonly onChoose: () => Promise<Folder | null>;
  readonly onTrust: (folderId: string) => Promise<Folder | null>;
  readonly onChosen: (folderId: string) => void;
}) {
  const [asked, setAsked] = useState<Folder | null>(null);
  return (
    <div className={styles["waiting"]}>
      <p>
        This chat was held in <code>{props.wantedFolder}</code>.
      </p>
      <button
        type="button"
        onClick={() => {
          void props.onChoose().then((picked) => {
            if (picked?.trusted === false) setAsked(picked);
            else if (picked !== null) props.onChosen(picked.folderId);
          });
        }}
      >
        Choose folder to continue
      </button>
      {asked !== null && (
        <TrustDialog
          path={asked.path}
          onTrust={() => {
            setAsked(null);
            void props.onTrust(asked.folderId).then((trusted) => {
              if (trusted !== null) props.onChosen(trusted.folderId);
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
