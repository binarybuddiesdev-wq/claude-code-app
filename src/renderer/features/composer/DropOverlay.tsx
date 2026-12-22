import { useEffect, useState } from "react";
import styles from "./composer.module.css";

/** Takes files dropped anywhere on the window (F7). */
export function DropOverlay(props: {
  readonly onDrop: (files: readonly File[]) => void;
}) {
  const { onDrop } = props;
  const [isOver, setOver] = useState(false);

  useEffect(() => {
    // Enter and leave fire for every element crossed, so they are counted.
    let depth = 0;
    const hasFiles = (event: DragEvent) =>
      event.dataTransfer?.types.includes("Files") === true;
    const enter = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      depth += 1;
      setOver(true);
    };
    const leave = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      depth = Math.max(0, depth - 1);
      setOver(depth > 0);
    };
    const over = (event: DragEvent) => {
      if (hasFiles(event)) event.preventDefault();
    };
    const drop = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      depth = 0;
      setOver(false);
      onDrop([...(event.dataTransfer?.files ?? [])]);
    };
    const listeners = [
      ["dragenter", enter],
      ["dragleave", leave],
      ["dragover", over],
      ["drop", drop],
    ] as const;
    for (const [name, listener] of listeners) {
      window.addEventListener(name, listener);
    }
    return () => {
      for (const [name, listener] of listeners) {
        window.removeEventListener(name, listener);
      }
    };
  }, [onDrop]);

  return isOver ? (
    <div className={styles["drop"]}>Drop files to attach</div>
  ) : null;
}
