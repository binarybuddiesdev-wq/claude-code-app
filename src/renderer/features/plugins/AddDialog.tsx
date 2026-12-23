import { useState } from "react";
import { PluginAddSchema, type PluginAddition } from "../../../shared/ipc";
import { keepFocusInside } from "../../ui/Dialog";
import dialog from "../../ui/dialog.module.css";
import styles from "./plugins.module.css";

/** F20. Main asks once more, in a Windows dialog, before anything is added. */
export function AddDialog(props: {
  readonly kind: PluginAddition["kind"];
  readonly onAdd: (addition: PluginAddition) => void;
  readonly onClose: () => void;
}) {
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const isConnector = props.kind === "connector";
  const wanted = PluginAddSchema.safeParse(
    isConnector ? { kind: props.kind, name, url } : { kind: props.kind, url },
  );
  return (
    <div
      className={dialog["backdrop"]}
      onKeyDown={(event) => {
        keepFocusInside(event);
        if (event.key !== "Escape") return;
        event.stopPropagation();
        props.onClose();
      }}
    >
      <form
        className={dialog["dialog"]}
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-title"
        onSubmit={(event) => {
          event.preventDefault();
          if (!wanted.success) return;
          props.onAdd(wanted.data);
          props.onClose();
        }}
      >
        <h2 id="add-title">
          {isConnector ? "Add a connector" : "Add a marketplace"}
        </h2>
        {isConnector && (
          <label className={styles["field"]}>
            Name
            <input
              autoFocus
              value={name}
              placeholder="my-connector"
              onChange={(event) => {
                setName(event.target.value);
              }}
            />
          </label>
        )}
        <label className={styles["field"]}>
          Address
          <input
            autoFocus={!isConnector}
            value={url}
            placeholder="https://"
            onChange={(event) => {
              setUrl(event.target.value);
            }}
          />
        </label>
        <p className={styles["note"]}>
          Only https addresses.
          {isConnector && " Use letters, digits, - and _ in the name."}
        </p>
        <div className={dialog["actions"]}>
          <button type="button" onClick={props.onClose}>
            Cancel
          </button>
          <button type="submit" disabled={!wanted.success}>
            Add
          </button>
        </div>
      </form>
    </div>
  );
}
