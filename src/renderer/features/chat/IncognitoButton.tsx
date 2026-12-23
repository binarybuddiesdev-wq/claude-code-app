import { Icon } from "../../ui/icons";
import styles from "./chat-title.module.css";

/** F31: the next chat is not kept. */
export function IncognitoButton(props: {
  readonly isOn: boolean;
  readonly onToggle: () => void;
}) {
  return (
    <button
      type="button"
      className={styles["incognito"]}
      aria-label="Incognito chat"
      aria-pressed={props.isOn}
      title={props.isOn ? "Turn off incognito" : "Use incognito"}
      onClick={props.onToggle}
    >
      <Icon name="ghost" />
    </button>
  );
}
