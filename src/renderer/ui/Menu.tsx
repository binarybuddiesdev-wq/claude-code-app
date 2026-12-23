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
  /** Does something, rather than being one of a set of choices. */
  readonly isAction?: boolean;
  readonly onSelect: () => void;
}

/** A button that opens a list of choices: arrows move, Escape and leaving close it. */
export function Menu(props: {
  readonly label: string;
  /** For a button whose content is not its name. */
  readonly buttonLabel?: string;
  readonly button: ReactNode;
  readonly items: readonly MenuItem[];
  readonly heading?: string;
  /** Further lists, each opened from a last row that shows its current value. */
  readonly submenus?: readonly {
    readonly label: string;
    readonly value: string;
    readonly items: readonly MenuItem[];
  }[];
  readonly opens?: "up" | "down";
  /** Which edge of the button the list lines up with. */
  readonly align?: "start" | "end";
}) {
  const [isOpen, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [isFlipped, setFlipped] = useState(false);
  const [at, setAt] = useState<number | null>(null);
  const submenu = at === null ? undefined : props.submenus?.[at];
  const shown = submenu?.items ?? props.items;

  // Measured before painting: a list with no room below opens upwards.
  useLayoutEffect(() => {
    const box = list.current?.getBoundingClientRect();
    const clip = list.current?.closest("[data-scroll]");
    const bottom = clip?.getBoundingClientRect().bottom ?? window.innerHeight;
    if (box !== undefined && box.bottom > bottom) setFlipped(true);
  }, [isOpen]);

  // The list was focused while its rows were swapped; now the first row is.
  useLayoutEffect(() => {
    if (document.activeElement === list.current) {
      list.current?.querySelector("button")?.focus();
    }
  }, [at]);

  const swap = (to: number | null) => {
    // Removing the focused row would blur the menu and close it.
    list.current?.focus();
    setAt(to);
  };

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
        aria-label={props.buttonLabel}
        onClick={() => {
          setOpen(!isOpen);
          setFlipped(false);
          setAt(null);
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
          tabIndex={-1}
        >
          {props.heading !== undefined && (
            <div className={styles["heading"]} aria-hidden="true">
              {props.heading}
            </div>
          )}
          {submenu !== undefined && (
            <button
              type="button"
              role="menuitem"
              className={styles["back"]}
              onClick={() => {
                swap(null);
              }}
            >
              <Icon name="chevronDown" />
              <span>{submenu.label}</span>
            </button>
          )}
          {shown.map((item, index) => (
            <button
              key={item.id}
              type="button"
              role={item.isAction === true ? "menuitem" : "menuitemradio"}
              aria-checked={
                item.isAction === true ? undefined : (item.isSelected ?? false)
              }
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
          {submenu === undefined &&
            props.submenus?.map((each, index) => (
              <button
                key={each.label}
                type="button"
                role="menuitem"
                aria-haspopup="menu"
                className={styles["more"]}
                onClick={() => {
                  swap(index);
                }}
              >
                <span>{each.label}</span>
                {each.value}
                <Icon name="chevronDown" />
              </button>
            ))}
        </div>
      )}
    </div>
  );
}
