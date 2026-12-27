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
  /** Muted text at the row's end, such as a shortcut. */
  readonly detail?: string;
  /** A line is drawn above it. */
  readonly isSeparated?: boolean;
  /** A small tag after the label. */
  readonly badge?: string;
  /** A key that picks it while the menu is open; "Backspace" or one letter. */
  readonly shortcut?: string;
  readonly isDanger?: boolean;
  /** Stays in a searched list whatever is typed. */
  readonly isPinned?: boolean;
  /** A further list beside the submenu this row is in. */
  readonly children?: readonly MenuItem[];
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
  /** Rows after the submenus. */
  readonly tail?: readonly MenuItem[];
  /** Further lists, each opened beside this one from a row showing its value. */
  readonly submenus?: readonly {
    readonly label: string;
    readonly icon?: ReactNode;
    readonly value: string;
    /** A line is drawn above its row. */
    readonly isSeparated?: boolean;
    /** Says what the choice means. */
    readonly note?: string;
    /** A box above the list that filters it; its words are the placeholder. */
    readonly search?: string;
    readonly items: readonly MenuItem[];
  }[];
  readonly opens?: "up" | "down";
  /** Placed over the page, so no scrolling parent cuts it off. */
  readonly isFloating?: boolean;
  /** For a list whose last rows must be seen without scrolling. */
  readonly isTall?: boolean;
  /** A floating list that opens to the right of its button. */
  readonly isBeside?: boolean;
  readonly triggerClass?: string | undefined;
  /** The page on show is one this menu leads to. */
  readonly isCurrent?: boolean;
  readonly onOpen?: () => void;
  /** Which edge of the button the list lines up with. */
  readonly align?: "start" | "end";
}) {
  const [isOpen, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [isFlipped, setFlipped] = useState(false);
  const [at, setAt] = useState<number | null>(null);
  const [query, setQuery] = useState("");
  const [deep, setDeep] = useState<string | null>(null);
  const deeper = useRef<HTMLDivElement>(null);
  const deepRow = useRef<HTMLButtonElement | null>(null);
  const side = useRef<HTMLDivElement>(null);
  const rows = useRef<(HTMLButtonElement | null)[]>([]);
  const submenu = at === null ? undefined : props.submenus?.[at];

  // Measured before painting, and again when rows arrive while it is open: a list
  // with no room below opens upwards.
  useLayoutEffect(() => {
    const box = list.current?.getBoundingClientRect();
    const clip = list.current?.closest("[data-scroll]");
    const bottom = clip?.getBoundingClientRect().bottom ?? window.innerHeight;
    if (box !== undefined && box.bottom > bottom) setFlipped(true);
  }, [isOpen, props.items.length, props.submenus?.length]);

  useLayoutEffect(() => {
    const panel = list.current;
    const button = trigger.current?.getBoundingClientRect();
    if (props.isFloating !== true || panel === null || button === undefined) {
      return;
    }
    const below = button.bottom + 4;
    const height = panel.offsetHeight;
    const top =
      below + height > window.innerHeight - 8 ? button.top - height - 4 : below;
    if (props.isBeside === true) {
      const level = Math.min(button.top - 4, window.innerHeight - height - 8);
      panel.style.top = `${String(Math.max(level, 8))}px`;
      panel.style.left = `${String(button.right + 12)}px`;
      return;
    }
    panel.style.top = `${String(Math.max(top, 8))}px`;
    panel.style.right = `${String(window.innerWidth - button.right)}px`;
  }, [isOpen, props.isFloating, props.isBeside]);

  // Level with its row, and on whichever side of the list has room.
  useLayoutEffect(() => {
    const panel = side.current;
    const row = at === null ? null : rows.current[at];
    const box = list.current?.getBoundingClientRect();
    if (panel === null || row == null || box === undefined) return;
    const { offsetWidth: width, offsetHeight: height } = panel;
    const right = box.right + 4;
    const left =
      right + width > window.innerWidth ? box.left - width - 4 : right;
    // A searched list ends level with its row, the others start there.
    const level = row.getBoundingClientRect();
    const wanted =
      panel.querySelector("input") === null
        ? level.top - 5
        : level.bottom + 5 - height;
    const top = Math.min(wanted, window.innerHeight - height - 8);
    panel.style.left = `${String(left)}px`;
    panel.style.top = `${String(Math.max(top, 8))}px`;
  }, [at]);

  useLayoutEffect(() => {
    const panel = deeper.current;
    const row = deepRow.current?.getBoundingClientRect();
    const box = side.current?.getBoundingClientRect();
    if (panel === null || row === undefined || box === undefined) return;
    const { offsetWidth: width, offsetHeight: height } = panel;
    const right = box.right + 4;
    const left =
      right + width > window.innerWidth ? box.left - width - 4 : right;
    const top = Math.min(row.top - 5, window.innerHeight - height - 8);
    panel.style.left = `${String(left)}px`;
    panel.style.top = `${String(Math.max(top, 8))}px`;
  }, [deep]);

  const enterDeeper = () => {
    requestAnimationFrame(() =>
      deeper.current?.querySelector("button")?.focus(),
    );
  };

  const enter = () => {
    // After the panel exists.
    requestAnimationFrame(() =>
      side.current?.querySelector<HTMLElement>("input, button")?.focus(),
    );
  };

  const close = () => {
    setOpen(false);
    trigger.current?.focus();
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (!isOpen) return;
    const isAside = side.current?.contains(document.activeElement) === true;
    // In the search box the arrows and letters belong to the words.
    const isTyping = document.activeElement instanceof HTMLInputElement;
    const isDeeper = deeper.current?.contains(document.activeElement) === true;
    const isBack =
      event.key === "ArrowLeft" && (isAside || isDeeper) && !isTyping;
    if (event.key === "Escape" || isBack) {
      // Escape also stops a reply; with a menu open it only closes the menu.
      event.stopPropagation();
      if (isDeeper) {
        deepRow.current?.focus();
        setDeep(null);
        return;
      }
      if (!isAside || at === null) {
        close();
        return;
      }
      rows.current[at]?.focus();
      setAt(null);
      return;
    }
    if (event.key === "ArrowRight" && isAside) {
      if (document.activeElement === deepRow.current) enterDeeper();
      return;
    }
    if (event.key === "ArrowRight" && !isTyping) {
      const row = rows.current.findIndex((r) => r === document.activeElement);
      if (row === -1) return;
      setAt(row);
      enter();
      return;
    }
    const picked = [...props.items, ...(props.tail ?? [])].find(
      (item) => item.shortcut?.toLowerCase() === event.key.toLowerCase(),
    );
    if (picked !== undefined && !isTyping && !event.ctrlKey && !event.altKey) {
      event.preventDefault();
      event.stopPropagation();
      close();
      picked.onSelect();
      return;
    }
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (step === undefined) return;
    event.preventDefault();
    const inner = isAside ? side.current : list.current;
    const panel = isDeeper ? deeper.current : inner;
    const items = [...(panel?.querySelectorAll("button") ?? [])];
    const now = items.findIndex((item) => item === document.activeElement);
    items.at((now + step + items.length) % items.length)?.focus();
  };

  /** Leaving the row closes its list, unless the user is typing in it. */
  const leaveSubmenu = () => {
    if (side.current?.contains(document.activeElement) !== true) setAt(null);
  };
  const wanted = query.trim().toLowerCase();

  const row = (item: MenuItem, isFirst: boolean) => (
    <button
      key={item.id}
      type="button"
      role={item.isAction === true ? "menuitem" : "menuitemradio"}
      aria-checked={
        item.isAction === true ? undefined : (item.isSelected ?? false)
      }
      title={item.hint}
      autoFocus={isFirst}
      aria-keyshortcuts={item.shortcut}
      className={[
        item.isSeparated === true && styles["separated"],
        item.isDanger === true && styles["danger"],
      ]
        .filter(Boolean)
        .join(" ")}
      aria-haspopup={item.children === undefined ? undefined : "menu"}
      aria-expanded={item.children === undefined ? undefined : deep === item.id}
      onFocus={(event) => {
        if (item.children !== undefined) deepRow.current = event.currentTarget;
      }}
      onMouseEnter={(event) => {
        // A row of the further list itself leaves it open.
        if (deeper.current?.contains(event.currentTarget) === true) return;
        if (item.children !== undefined) deepRow.current = event.currentTarget;
        setDeep(item.children === undefined ? null : item.id);
      }}
      onClick={(event) => {
        if (item.children !== undefined) {
          deepRow.current = event.currentTarget;
          setDeep(item.id);
          enterDeeper();
          return;
        }
        close();
        item.onSelect();
      }}
    >
      {item.icon}
      <span>
        {item.label}
        {item.badge !== undefined && (
          <em className={styles["badge"]}>{item.badge}</em>
        )}
        {item.description !== undefined && <small>{item.description}</small>}
      </span>
      {item.detail !== undefined && (
        <span className={styles["detail"]}>{item.detail}</span>
      )}
      {item.shortcut !== undefined && (
        <span className={styles["detail"]} aria-hidden="true">
          {item.shortcut}
        </span>
      )}
      {item.isSelected === true && <Icon name="check" />}
      {item.children !== undefined && <Icon name="forward" />}
    </button>
  );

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
        className={props.triggerClass ?? styles["trigger"]}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        aria-label={props.buttonLabel}
        aria-current={props.isCurrent === true ? "page" : undefined}
        onClick={() => {
          if (!isOpen) props.onOpen?.();
          setOpen(!isOpen);
          setFlipped(false);
          setAt(null);
          setDeep(null);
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
            props.isFloating === true && styles["floating"],
            props.isTall === true && styles["tall"],
            props.isBeside === true && styles["beside"],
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
          <div onMouseEnter={leaveSubmenu}>
            {props.items.map((item, index) => row(item, index === 0))}
          </div>
          {props.submenus?.map((each, index) => (
            <button
              key={each.label}
              ref={(element) => {
                rows.current[index] = element;
              }}
              type="button"
              role="menuitem"
              aria-haspopup="menu"
              aria-expanded={at === index}
              className={[
                styles["more"],
                each.isSeparated === true && styles["separated"],
              ]
                .filter(Boolean)
                .join(" ")}
              onMouseEnter={() => {
                setAt(index);
                setQuery("");
                setDeep(null);
              }}
              onClick={() => {
                setAt(index);
                enter();
              }}
            >
              {each.icon}
              <span>{each.label}</span>
              {each.value}
              <Icon name="forward" />
            </button>
          ))}
          <div onMouseEnter={leaveSubmenu}>
            {props.tail?.map((item) => row(item, false))}
          </div>
        </div>
      )}
      {isOpen && submenu !== undefined && (
        <div
          className={[styles["list"], styles["side"]].join(" ")}
          role="menu"
          aria-label={submenu.label}
          ref={side}
        >
          {submenu.note !== undefined && (
            <p className={styles["note"]}>{submenu.note}</p>
          )}
          {submenu.search !== undefined && (
            <input
              type="search"
              className={styles["search"]}
              aria-label={submenu.search}
              placeholder={submenu.search}
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
              }}
            />
          )}
          {submenu.items
            .filter(
              (item) =>
                submenu.search === undefined ||
                item.isPinned === true ||
                item.label.toLowerCase().includes(wanted),
            )
            .map((item) => row(item, false))}
        </div>
      )}
      {isOpen && submenu !== undefined && deep !== null && (
        <div
          className={[styles["list"], styles["side"]].join(" ")}
          role="menu"
          aria-label={submenu.items.find((item) => item.id === deep)?.label}
          ref={deeper}
        >
          {submenu.items
            .find((item) => item.id === deep)
            ?.children?.map((item) => row(item, false))}
        </div>
      )}
    </div>
  );
}
