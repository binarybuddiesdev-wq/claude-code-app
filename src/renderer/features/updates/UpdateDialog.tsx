import { useEffect, useState } from "react";
import type { AppErrorCode } from "../../../shared/errors";
import type { AppStore } from "../../stores/app-store";
import dialog from "../../ui/dialog.module.css";
import { keepFocusInside } from "../../ui/Dialog";
import { ERROR_MESSAGES } from "../health/error-messages";
import styles from "./updates.module.css";

type Stage =
  | { readonly kind: "checking" }
  | { readonly kind: "newest" }
  | { readonly kind: "available"; readonly version: string }
  | { readonly kind: "downloading"; readonly percent: number }
  | { readonly kind: "ready" }
  | { readonly kind: "failed"; readonly code: AppErrorCode };

const TEXT = (stage: Stage, version: string) => {
  switch (stage.kind) {
    case "checking":
      return "Checking for updates…";
    case "newest":
      return `You have the newest version (${version}).`;
    case "available":
      return `Version ${stage.version} is available. You have ${version}.`;
    case "downloading":
      return `Downloading… ${String(stage.percent)}%`;
    case "ready":
      return "Downloaded. Installing closes the app and stops running replies.";
    case "failed":
      return ERROR_MESSAGES[stage.code];
  }
};

/** Opening it is the click that checks; downloading and installing are two more (F37). */
export function UpdateDialog(props: {
  readonly updates: AppStore["updates"];
  readonly version: string;
  readonly onClose: () => void;
}) {
  const { updates } = props;
  const [stage, setStage] = useState<Stage>({ kind: "checking" });
  const [isInstalling, setInstalling] = useState(false);

  useEffect(() => {
    void updates.check().then((found) => {
      if (!found.ok) setStage({ kind: "failed", code: found.error.code });
      else if (found.value === null) setStage({ kind: "newest" });
      else setStage({ kind: "available", version: found.value });
    });
    return updates.onProgress((percent) => {
      // Only for a download this panel is waiting on.
      setStage((now) =>
        now.kind === "downloading" ? { kind: "downloading", percent } : now,
      );
    });
  }, [updates]);

  const download = () => {
    setStage({ kind: "downloading", percent: 0 });
    void updates.download().then((done) => {
      setStage(
        done.ok ? { kind: "ready" } : { kind: "failed", code: done.error.code },
      );
    });
  };

  return (
    <div
      className={dialog["backdrop"]}
      onKeyDown={(event) => {
        keepFocusInside(event);
        if (event.key !== "Escape") return;
        // Escape also stops a reply; with a dialog open it must not.
        event.stopPropagation();
        props.onClose();
      }}
    >
      <div
        className={dialog["dialog"]}
        role="dialog"
        aria-modal="true"
        aria-labelledby="updates-title"
      >
        <h2 id="updates-title">Updates</h2>
        <p role="status">{TEXT(stage, props.version)}</p>
        {stage.kind === "downloading" && (
          <progress
            className={styles["bar"]}
            value={stage.percent}
            max={100}
            aria-label="Downloaded"
          />
        )}
        <div className={dialog["actions"]}>
          <button type="button" autoFocus onClick={props.onClose}>
            Close
          </button>
          {stage.kind === "available" && (
            <button type="button" onClick={download}>
              Download
            </button>
          )}
          {stage.kind === "ready" && (
            <button
              type="button"
              disabled={isInstalling}
              onClick={() => {
                setInstalling(true);
                void updates.install();
              }}
            >
              Restart and install
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
