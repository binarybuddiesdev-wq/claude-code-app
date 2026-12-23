import type { ReactNode } from "react";
import { Icon } from "../../ui/icons";
import { Menu } from "../../ui/Menu";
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
  /** A grey box, as on the desktop app's Code page. */
  readonly isFilled?: boolean;
  readonly onChange: (value: Value) => void;
}) {
  const chosen = props.options.find((option) => option.id === props.value);
  return (
    <Row title={props.label} hint={props.hint}>
      <Menu
        label={props.label}
        buttonLabel={props.label}
        isFloating
        triggerClass={
          styles[props.isFilled === true ? "filledChoice" : "choice"]
        }
        button={
          <>
            {chosen?.label}
            <Icon name="chevronDown" />
          </>
        }
        items={props.options.map((option) => ({
          id: option.id,
          label: option.label,
          isSelected: option.id === props.value,
          onSelect: () => {
            props.onChange(option.id);
          },
        }))}
      />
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
