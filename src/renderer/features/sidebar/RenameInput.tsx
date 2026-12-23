import { useState } from "react";

/** Enter keeps the new name; Escape or leaving drops it. */
export function RenameInput(props: {
  readonly title: string;
  readonly className: string | undefined;
  readonly onRename: (title: string) => void;
  readonly onClose: () => void;
}) {
  const [name, setName] = useState(props.title);
  return (
    <input
      className={props.className}
      aria-label="Chat name"
      maxLength={200}
      autoFocus
      value={name}
      onFocus={(event) => {
        event.target.select();
      }}
      onChange={(event) => {
        setName(event.target.value);
      }}
      onBlur={props.onClose}
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          const title = name.trim();
          props.onClose();
          if (title !== "" && title !== props.title) props.onRename(title);
        }
        if (event.key === "Escape") {
          event.stopPropagation();
          props.onClose();
        }
      }}
    />
  );
}
