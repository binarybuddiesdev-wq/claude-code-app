import { useState } from "react";
import { Icon } from "../../ui/icons";
import { visible } from "../approvals/visible";
import { ChangeView } from "./ChangeView";
import type { FileChange } from "./changes";
import styles from "./chat.module.css";
import { LineCounts } from "./LineCounts";
import { changeOf } from "./step-text";
import { StepButtons } from "./StepButtons";
import { UndoButton } from "./UndoButton";

function Row({ file }: { readonly file: FileChange }) {
  const [isOpen, setOpen] = useState(false);
  const name = file.path.split(/[\\/]/).at(-1) ?? "";
  const last = file.edits.at(-1);
  return (
    <li>
      <button
        type="button"
        className={styles["changedRow"]}
        aria-expanded={isOpen}
        title={visible(file.path)}
        onClick={() => {
          setOpen(!isOpen);
        }}
      >
        <span className={styles["summary"]}>{visible(name)}</span>
        <LineCounts added={file.added} removed={file.removed} />
        <Icon name="chevronDown" />
      </button>
      {isOpen && last !== undefined && (
        <StepButtons toolUseId={last.toolUseId} path={file.path} />
      )}
      {isOpen &&
        file.edits.map((edit) => {
          const change = changeOf(edit.toolName, edit.input);
          return (
            change !== undefined && (
              <div key={edit.id} className={styles["changedDiff"]}>
                <ChangeView
                  path={file.path}
                  {...change}
                  firstLine={
                    edit.toolName === "Write" ? 1 : edit.result?.firstLine
                  }
                />
              </div>
            )
          );
        })}
    </li>
  );
}

/** The files an answer changed, each opening as diffs (F38). Nothing here opens a file. */
export function ChangedFiles({
  files,
  checkpoint,
  isUndone,
}: {
  readonly files: readonly FileChange[];
  /** Present on the newest card that can be undone (F49). */
  readonly checkpoint: string | undefined;
  readonly isUndone: boolean;
}) {
  return (
    <section className={styles["changed"]} aria-label="Changed files">
      <ul>
        {files.map((file) => (
          <Row key={file.path} file={file} />
        ))}
      </ul>
      {isUndone && <p className={styles["undone"]}>Undone</p>}
      {checkpoint !== undefined && (
        <UndoButton key={checkpoint} checkpoint={checkpoint} />
      )}
    </section>
  );
}
