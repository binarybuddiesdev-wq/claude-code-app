import {
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { Icon } from "./icons";
import styles from "./menu.module.css";

export interface MenuItem {
  readonly id: string;
  readonly label: string;
  readonly icon?: ReactNode;
  /** A second, muted line. */
  readonly description?: string;
  /** Shown on hover, for labels that are shortened. */
  readonly hint?: string;
  readonly isSelected?: boolean;
  readonly onSelect: () => void;
}

/** A button that opens a list of choices: arrows move, Escape and leaving close it. */
export function Menu(props: {
  readonly label: string;
  readonly button: ReactNode;
  readonly items: readonly MenuItem[];
  readonly heading?: string;
  readonly opens?: "up" | "down";
  /** Which edge of the button the list lines up with. */
  readonly align?: "start" | "end";
}) {
  const [isOpen, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [isFlipped, setFlipped] = useState(false);

  // Measured before painting: a list with no room below opens upwards.
  useLayoutEffect(() => {
    const box = list.current?.getBoundingClientRect();
    if (box !== undefined && box.bottom > window.innerHeight) setFlipped(true);
  }, [isOpen]);

  const close = () => {
    setOpen(false);
    trigger.current?.focus();
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (!isOpen) return;
    if (event.key === "Escape") {
      // Escape also stops a reply; with a menu open it only closes the menu.
      event.stopPropagation();
      close();
      return;
    }
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (step === undefined) return;
    event.preventDefault();
    const items = [...(list.current?.querySelectorAll("button") ?? [])];
    const at = items.findIndex((item) => item === document.activeElement);
    items.at((at + step + items.length) % items.length)?.focus();
  };

  return (
    <div
      className={styles["root"]}
      onKeyDown={onKeyDown}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <button
        type="button"
        ref={trigger}
        className={styles["trigger"]}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        onClick={() => {
          setOpen(!isOpen);
          setFlipped(false);
        }}
      >
        {props.button}
      </button>
      {isOpen && (
        <div
          className={[
            styles["list"],
            (props.opens === "up" || isFlipped) && styles["up"],
            props.align === "end" && styles["end"],
          ]
            .filter(Boolean)
            .join(" ")}
          role="menu"
          aria-label={props.label}
          ref={list}
        >
          {props.heading !== undefined && (
            <div className={styles["heading"]} aria-hidden="true">
              {props.heading}
            </div>
          )}
          {props.items.map((item, index) => (
            <button
              key={item.id}
              type="button"
              role="menuitemradio"
              aria-checked={item.isSelected ?? false}
              title={item.hint}
              autoFocus={index === 0}
              onClick={() => {
                close();
                item.onSelect();
              }}
            >
              {item.icon}
              <span>
                {item.label}
                {item.description !== undefined && (
                  <small>{item.description}</small>
                )}
              </span>
              {item.isSelected === true && <Icon name="check" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
