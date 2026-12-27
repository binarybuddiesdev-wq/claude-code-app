import type { Result } from "../../../shared/errors";
import type { Panel } from "../../stores/panel";
import type { Copy } from "../../ui/CopyButton";
import { Icon } from "../../ui/icons";
import { visible } from "../approvals/visible";
import preview from "../composer/preview.module.css";
import { FilePanel } from "./FilePanel";
import { Outputs, type OutputsOf } from "./Outputs";
import styles from "./made-files.module.css";
import type { SentFileActions } from "./SentFiles";
import { TextFileView } from "./TextFileView";

/** What stands beside the chat: one tab a file (F41, F47). */
export function SidePanel(props: {
  readonly panel: Panel;
  readonly files: SentFileActions;
  readonly outputs: OutputsOf;
  readonly read: (toolUseId: string) => Promise<Result<{ content: string }>>;
  readonly onCopy: Copy;
  readonly onSelect: (key: string) => void;
  readonly onClose: () => void;
  readonly onToggleWide: () => void;
  /** A card waits for an answer. */
  readonly isWaiting: boolean;
}) {
  const { panel, onClose } = props;
  const tab = panel.tabs.find((each) => each.key === panel.active);
  if (tab === undefined) return null;
  const close = (
    <button
      type="button"
      className={preview["close"]}
      aria-label="Close preview"
      onClick={onClose}
    >
      <Icon name="close" />
    </button>
  );
  return (
    <aside
      aria-label="File preview"
      data-set-aside={
        (panel.isSetAside === true && props.isWaiting) || undefined
      }
      className={`${styles["panel"] ?? ""} ${panel.isWide ? (styles["wide"] ?? "") : ""}`}
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        // Escape also stops a reply; inside the panel it only closes it.
        event.stopPropagation();
        onClose();
      }}
    >
      <div className={styles["bar"]}>
        <div role="tablist" aria-label="Open files" className={styles["tabs"]}>
          {panel.tabs.length > 1 &&
            panel.tabs.map((each) => (
              <button
                key={each.key}
                type="button"
                role="tab"
                aria-selected={each.key === panel.active}
                onClick={() => {
                  props.onSelect(each.key);
                }}
              >
                {visible(each.name)}
              </button>
            ))}
        </div>
        <button
          type="button"
          className={styles["open"]}
          aria-pressed={panel.isWide}
          onClick={props.onToggleWide}
        >
          Full width
        </button>
      </div>
      {"isOutputs" in tab ? (
        <Outputs of={props.outputs} close={close} />
      ) : "item" in tab ? (
        <FilePanel
          key={tab.key}
          item={tab.item}
          actions={props.files}
          close={close}
        />
      ) : (
        <TextFileView
          key={tab.toolUseId}
          name={tab.name}
          toolUseId={tab.toolUseId}
          read={props.read}
          onCopy={props.onCopy}
          close={close}
        />
      )}
    </aside>
  );
}
