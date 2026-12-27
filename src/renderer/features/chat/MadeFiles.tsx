import { useState } from "react";
import type { Attachment } from "../../../shared/chat";
import type { Result } from "../../../shared/errors";
import { Icon } from "../../ui/icons";
import { Menu } from "../../ui/Menu";
import { visible } from "../approvals/visible";
import { ERROR_MESSAGES } from "../health/error-messages";
import styles from "./made-files.module.css";
import { describeMade } from "./made-kinds";
import type { SentFileActions } from "./SentFiles";

function Card(props: {
  readonly item: Attachment;
  readonly actions: SentFileActions;
}) {
  const { item, actions } = props;
  const [failure, setFailure] = useState<string>();
  const { title, kind, openLabel } = describeMade(item.name);
  const report = (done: Result<void>) => {
    setFailure(done.ok ? undefined : ERROR_MESSAGES[done.error.code]);
  };
  const face = (
    <>
      <Icon name="file" />
      <span className={styles["words"]}>
        <span className={styles["name"]}>{visible(title)}</span>
        <span className={styles["kind"]}>{kind}</span>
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
          onClick={() => {
            actions.show(item);
          }}
        >
          {face}
        </button>
      ) : (
        <span className={styles["face"]}>{face}</span>
      )}
      <button
        type="button"
        className={styles["open"]}
        aria-label={`${openLabel}: ${item.name}`}
        onClick={() => void actions.open(item.attachmentId).then(report)}
      >
        {openLabel}
      </button>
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

/** The documents an answer made (F41). */
export function MadeFiles(props: {
  readonly items: readonly Attachment[];
  readonly actions: SentFileActions;
}) {
  return (
    <section aria-label="Files made">
      <ul className={styles["list"]}>
        {props.items.map((item) => (
          <Card key={item.attachmentId} item={item} actions={props.actions} />
        ))}
      </ul>
    </section>
  );
}
