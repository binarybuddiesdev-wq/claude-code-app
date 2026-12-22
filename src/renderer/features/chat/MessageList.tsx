import { useEffect, useRef, useState } from "react";
import type { Item } from "../../stores/apply-event";
import type { Copy } from "../../ui/CopyButton";
import styles from "./chat.module.css";
import { Message } from "./Message";

/** How close to the end still counts as "at the bottom". */
const NEAR_BOTTOM = 40;

export function MessageList(props: {
  readonly items: readonly Item[];
  readonly onOpenLink: (url: string) => void;
  readonly onRetry: () => void;
  readonly onCopy: Copy;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const [isFollowing, setFollowing] = useState(true);

  const toBottom = () => {
    const element = scroller.current;
    if (element !== null) element.scrollTop = element.scrollHeight;
  };
  // Follows the stream only while the reader is at the bottom (05 §6).
  useEffect(() => {
    if (isFollowing) toBottom();
  }, [props.items, isFollowing]);

  return (
    <div
      className={styles["scroller"]}
      ref={scroller}
      onScroll={({ currentTarget: el }) => {
        setFollowing(
          el.scrollHeight - el.scrollTop - el.clientHeight < NEAR_BOTTOM,
        );
      }}
    >
      <div className={styles["column"]} role="log">
        {props.items.map((item) => (
          <Message
            key={item.id}
            item={item}
            onOpenLink={props.onOpenLink}
            onRetry={props.onRetry}
            onCopy={props.onCopy}
          />
        ))}
      </div>
      {!isFollowing && (
        <button
          type="button"
          className={styles["jump"]}
          aria-label="Jump to the latest message"
          onClick={() => {
            setFollowing(true);
            toBottom();
          }}
        >
          ↓
        </button>
      )}
    </div>
  );
}
