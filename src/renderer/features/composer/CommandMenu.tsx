import styles from "./composer.module.css";

export interface Command {
  readonly name: string;
  readonly description: string;
}

const SHOWN = 8;

/** Those that start with what was typed, then those that only contain it. */
export function matching(
  commands: readonly Command[],
  typed: string,
): readonly Command[] {
  const wanted = typed.toLowerCase();
  const starts = (each: Command) => each.name.toLowerCase().startsWith(wanted);
  return [
    ...commands.filter(starts),
    ...commands.filter(
      (each) => !starts(each) && each.name.toLowerCase().includes(wanted),
    ),
  ];
}

/** F23, F45. The keys are handled by the box, which keeps the focus. */
export function CommandMenu(props: {
  readonly commands: readonly Command[];
  readonly label: string;
  /** Shown before each name: "/" for a command. */
  readonly prefix: string;
  readonly at: number;
  readonly opens: "up" | "down";
  readonly onPick: (name: string) => void;
}) {
  const from = Math.max(0, props.at - SHOWN + 1);
  return (
    <div
      className={styles[props.opens === "up" ? "commandsUp" : "commandsDown"]}
      id="commands"
      role="listbox"
      aria-label={props.label}
    >
      {props.commands.slice(from, from + SHOWN).map((command, index) => (
        <button
          key={command.name}
          type="button"
          role="option"
          id={`command-${String(from + index)}`}
          aria-selected={from + index === props.at}
          // The box must not lose the focus to a click.
          onMouseDown={(event) => {
            event.preventDefault();
          }}
          onClick={() => {
            props.onPick(command.name);
          }}
        >
          <strong>
            {props.prefix}
            {command.name}
          </strong>
          <span>{command.description}</span>
        </button>
      ))}
    </div>
  );
}
