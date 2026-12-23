import type { ReactNode } from "react";
import { Icon } from "../../ui/icons";
import toggle from "../../ui/switch.module.css";
import styles from "./settings.module.css";

/** One setting: what it is on the left, its control on the right. */
export function Row(props: {
  readonly title: string;
  readonly hint?: string | undefined;
  readonly children: ReactNode;
}) {
  return (
    <div className={styles["row"]}>
      <div>
        <div>{props.title}</div>
        {props.hint !== undefined && <small>{props.hint}</small>}
      </div>
      {props.children}
    </div>
  );
}

interface Option<Value> {
  readonly id: Value;
  readonly label: string;
}

export function Choice<Value extends string>(props: {
  readonly label: string;
  readonly hint?: string | undefined;
  readonly value: Value;
  readonly options: readonly Option<Value>[];
  readonly onChange: (value: Value) => void;
}) {
  return (
    <Row title={props.label} hint={props.hint}>
      <span className={styles["select"]}>
        <select
          aria-label={props.label}
          value={props.value}
          onChange={(event) => {
            const chosen = props.options.find(
              (option) => option.id === event.target.value,
            );
            if (chosen !== undefined) props.onChange(chosen.id);
          }}
        >
          {props.options.map((option) => (
            <option key={option.id} value={option.id}>
              {option.label}
            </option>
          ))}
        </select>
        <Icon name="chevronDown" />
      </span>
    </Row>
  );
}

export function Toggle(props: {
  readonly label: string;
  readonly hint?: string;
  readonly isOn: boolean;
  readonly onChange: (isOn: boolean) => void;
}) {
  return (
    <Row title={props.label} hint={props.hint}>
      <input
        type="checkbox"
        role="switch"
        className={toggle["switch"]}
        aria-label={props.label}
        checked={props.isOn}
        onChange={(event) => {
          props.onChange(event.target.checked);
        }}
      />
    </Row>
  );
}
