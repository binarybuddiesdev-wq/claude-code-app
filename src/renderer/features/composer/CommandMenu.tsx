import { HIDDEN_COMMANDS } from "../../stores/app-commands";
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
  const offered = commands.filter(({ name }) => !HIDDEN_COMMANDS.has(name));
  const starts = (each: Command) => each.name.toLowerCase().startsWith(wanted);
  return [
    ...offered.filter(starts),
    ...offered.filter(
      (each) => !starts(each) && each.name.toLowerCase().includes(wanted),
    ),
  ];
}

/** F23. The keys are handled by the box, which keeps the focus. */
export function CommandMenu(props: {
  readonly commands: readonly Command[];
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
      aria-label="Commands"
    >
      {props.commands.slice(from, from + SHOWN).map((command, index) => (
        <button
          key={command.name}
          type="button"
          role="option"
          id={`command-${command.name}`}
          aria-selected={from + index === props.at}
          // The box must not lose the focus to a click.
          onMouseDown={(event) => {
            event.preventDefault();
          }}
          onClick={() => {
            props.onPick(command.name);
          }}
        >
          <strong>/{command.name}</strong>
          <span>{command.description}</span>
        </button>
      ))}
    </div>
  );
}
