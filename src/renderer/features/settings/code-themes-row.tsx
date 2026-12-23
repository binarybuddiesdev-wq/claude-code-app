import type { Preferences } from "../../../shared/preferences";
import {
  DARK_THEMES,
  LIGHT_THEMES,
  type CodeTheme,
} from "../../ui/code-themes";
import { Icon } from "../../ui/icons";
import { Menu } from "../../ui/Menu";
import styles from "./settings.module.css";

/** The two code themes, each with a sample, as on the desktop app. */
export function CodeThemes(props: {
  readonly preferences: Preferences;
  readonly onChange: (change: Partial<Preferences>) => void;
}) {
  return (
    <div className={styles["themes"]}>
      <Picker
        label="Light code theme"
        themes={LIGHT_THEMES}
        value={props.preferences.codeThemeLight}
        onChange={(codeThemeLight) => {
          props.onChange({ codeThemeLight });
        }}
      />
      <Picker
        label="Dark code theme"
        themes={DARK_THEMES}
        value={props.preferences.codeThemeDark}
        onChange={(codeThemeDark) => {
          props.onChange({ codeThemeDark });
        }}
      />
    </div>
  );
}

function Picker<Id extends string>(props: {
  readonly label: string;
  readonly themes: Readonly<Record<Id, CodeTheme>>;
  readonly value: Id;
  readonly onChange: (id: Id) => void;
}) {
  const theme = props.themes[props.value];
  const ids = Object.keys(props.themes).filter((id): id is Id =>
    Object.hasOwn(props.themes, id),
  );
  return (
    <div>
      <Menu
        label={props.label}
        buttonLabel={props.label}
        isFloating
        triggerClass={styles["filledChoice"]}
        button={
          <>
            {theme.label}
            <Icon name="chevronDown" />
          </>
        }
        items={ids.map((id) => ({
          id,
          label: props.themes[id].label,
          isSelected: id === props.value,
          onSelect: () => {
            props.onChange(id);
          },
        }))}
      />
      <Sample theme={theme} />
    </div>
  );
}

function Sample({ theme }: { readonly theme: CodeTheme }) {
  const word = (text: string) => (
    <span style={{ color: theme.keyword }}>{text}</span>
  );
  const quoted = (text: string) => (
    <span style={{ color: theme.string }}>{text}</span>
  );
  return (
    <pre
      className={styles["sample"]}
      style={{ background: theme.bg, color: theme.text }}
      aria-hidden="true"
    >
      <span>
        1 {word("function")} greet(name: {word("string")}) {"{"}
      </span>
      <span style={{ background: theme.del }}>
        2 {"  "}
        {word("return")} {quoted('"Hello, "')} + name;
      </span>
      <span style={{ background: theme.add }}>
        2 {"  "}
        {word("return")} {quoted("`Hello, ${name}!`")};
      </span>
      <span>3 {"}"}</span>
    </pre>
  );
}
