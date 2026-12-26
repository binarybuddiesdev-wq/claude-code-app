import { useState } from "react";
import { createPortal } from "react-dom";
import type { Attachment } from "../../../shared/chat";
import type { Result } from "../../../shared/errors";
import { Icon } from "../../ui/icons";
import { Menu } from "../../ui/Menu";
import { visible } from "../approvals/visible";
import { AttachmentPreview } from "../composer/AttachmentPreview";
import { ERROR_MESSAGES } from "../health/error-messages";
import styles from "./made-files.module.css";
import type { SentFileActions } from "./SentFiles";

const KINDS: Readonly<Record<string, string>> = {
  docx: "Document",
  pdf: "Document",
  xlsx: "Spreadsheet",
  csv: "Spreadsheet",
  pptx: "Presentation",
};

function Card(props: {
  readonly item: Attachment;
  readonly actions: SentFileActions;
  readonly onOpen: () => void;
}) {
  const { item, actions } = props;
  const [failure, setFailure] = useState<string>();
  const dot = item.name.lastIndexOf(".");
  const ending = item.name.slice(dot + 1);
  const name = visible(item.name.slice(0, dot));
  const report = (done: Result<void>) => {
    setFailure(done.ok ? undefined : ERROR_MESSAGES[done.error.code]);
  };
  const face = (
    <>
      <Icon name="file" />
      <span className={styles["words"]}>
        <span className={styles["name"]}>{name}</span>
        <span className={styles["kind"]}>
          {[KINDS[ending.toLowerCase()] ?? "File", ending.toUpperCase()].join(
            " · ",
          )}
        </span>
      </span>
    </>
  );
  return (
    <li className={styles["card"]}>
      {item.isPreviewable === true ? (
        <button
          type="button"
          className={styles["face"]}
          aria-label={`Preview ${item.name}`}
          onClick={props.onOpen}
        >
          {face}
        </button>
      ) : (
        <span className={styles["face"]}>{face}</span>
      )}
      <button
        type="button"
        className={styles["action"]}
        aria-label={`Save ${item.name} as`}
        title="Save as"
        onClick={() => void actions.save(item.attachmentId).then(report)}
      >
        <Icon name="download" />
      </button>
      <Menu
        label={`More for ${item.name}`}
        buttonLabel={`More for ${item.name}`}
        button={<Icon name="ellipsis" />}
        triggerClass={styles["action"]}
        isFloating
        align="end"
        items={[
          {
            id: "reveal",
            label: "Show in Explorer",
            icon: <Icon name="folder" />,
            isAction: true,
            onSelect: () => void actions.reveal(item.attachmentId).then(report),
          },
        ]}
      />
      {failure !== undefined && (
        <p role="alert" className={styles["failure"]}>
          {failure}
        </p>
      )}
    </li>
  );
}

/** The documents an answer made (F41). Nothing here opens a file (S13). */
export function MadeFiles(props: {
  readonly items: readonly Attachment[];
  readonly actions: SentFileActions;
}) {
  const [opened, setOpened] = useState<Attachment | null>(null);
  const { load, save } = props.actions;
  return (
    <section aria-label="Files made">
      <ul className={styles["list"]}>
        {props.items.map((item) => (
          <Card
            key={item.attachmentId}
            item={item}
            actions={props.actions}
            onOpen={() => {
              setOpened(item);
            }}
          />
        ))}
      </ul>
      {opened !== null &&
        createPortal(
          <AttachmentPreview
            item={opened}
            load={load}
            save={save}
            onClose={() => {
              setOpened(null);
            }}
          />,
          document.body,
        )}
    </section>
  );
}
