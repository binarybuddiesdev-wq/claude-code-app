import {
  ModelChoiceSchema,
  PermissionModeSchema,
  ThemeSchema,
  type ModelChoice,
  type PermissionMode,
  type Theme,
} from "../../../shared/chat";
import dialog from "../../ui/dialog.module.css";
import { MODES } from "../composer/ModeMenu";
import { MODELS } from "../composer/ModelMenu";
import styles from "./settings.module.css";

const THEMES: readonly { readonly id: Theme; readonly label: string }[] = [
  { id: "system", label: "Match system" },
  { id: "light", label: "Light" },
  { id: "dark", label: "Dark" },
];

function Choice<Value extends string>(props: {
  readonly label: string;
  readonly value: Value;
  readonly options: readonly {
    readonly id: Value;
    readonly label: string;
  }[];
  readonly parse: (value: string) => Value;
  readonly onChange: (value: Value) => void;
  readonly hint?: string | undefined;
}) {
  return (
    <>
      <label className={styles["row"]}>
        <span>{props.label}</span>
        <select
          value={props.value}
          onChange={(event) => {
            props.onChange(props.parse(event.target.value));
          }}
        >
          {props.options.map((option) => (
            <option key={option.id} value={option.id}>
              {option.label}
            </option>
          ))}
        </select>
      </label>
      {props.hint !== undefined && (
        <p className={styles["hint"]}>{props.hint}</p>
      )}
    </>
  );
}

/** F13, and nothing else. */
export function SettingsDialog(props: {
  readonly theme: Theme;
  readonly model: ModelChoice;
  readonly mode: PermissionMode;
  readonly claudePath: string;
  readonly onTheme: (theme: Theme) => void;
  readonly onModel: (model: ModelChoice) => void;
  readonly onMode: (mode: PermissionMode) => void;
  readonly onRedetect: () => void;
  readonly onOpenData: () => void;
  readonly onClose: () => void;
}) {
  return (
    <div
      className={dialog["backdrop"]}
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        // Escape also stops a reply; here it only closes the dialog.
        event.stopPropagation();
        props.onClose();
      }}
    >
      <div
        className={dialog["dialog"]}
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-title"
      >
        <h2 id="settings-title">Settings</h2>
        <Choice
          label="Theme"
          value={props.theme}
          options={THEMES}
          parse={(value) => ThemeSchema.parse(value)}
          onChange={props.onTheme}
        />
        <Choice
          label="Default model"
          value={props.model}
          options={MODELS}
          parse={(value) => ModelChoiceSchema.parse(value)}
          onChange={props.onModel}
        />
        <Choice
          label="Default permission mode"
          value={props.mode}
          options={MODES}
          hint={MODES.find(({ id }) => id === props.mode)?.description}
          parse={(value) => PermissionModeSchema.parse(value)}
          onChange={props.onMode}
        />
        <div className={styles["row"]}>
          <span>
            Claude Code
            <code className={styles["path"]}>{props.claudePath}</code>
          </span>
          <button type="button" onClick={props.onRedetect}>
            Re-detect
          </button>
        </div>
        <div className={dialog["actions"]}>
          <button type="button" onClick={props.onOpenData}>
            Open data folder
          </button>
          <button type="button" autoFocus onClick={props.onClose}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
