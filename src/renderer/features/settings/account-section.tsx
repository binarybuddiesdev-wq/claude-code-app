import { useEffect } from "react";
import { WORKS } from "../../../shared/preferences";
import type { AppStore } from "../../stores/app-store";
import { useSelector } from "../../stores/create-store";
import { CopyButton } from "../../ui/CopyButton";
import { Choice, Row, Toggle } from "./controls";
import styles from "./settings.module.css";

/** Held by the account on claude.ai, so it is opened there. */
const ACCOUNT_PAGE = "https://claude.ai/settings/account";

export function AccountSection({ store }: { readonly store: AppStore }) {
  const preferences = useSelector(store, (state) => state.preferences);
  const account = useSelector(store, (state) => state.account);
  useEffect(() => {
    store.loadAccount();
  }, [store]);
  const shownName = preferences.fullName || preferences.name;
  const text = (label: string, key: "name" | "fullName", max: number) => (
    <Row title={label}>
      <input
        type="text"
        aria-label={label}
        maxLength={max}
        value={preferences[key]}
        onChange={(event) => {
          store.setPreferences({ [key]: event.target.value });
        }}
      />
    </Row>
  );
  return (
    <>
      <h3>Profile</h3>
      <Row title="Profile photo">
        <span className={styles["avatar"]} aria-hidden="true">
          {shownName.charAt(0).toUpperCase() || "C"}
        </span>
      </Row>
      {text("Full name", "fullName", 100)}
      {text("What should Claude call you?", "name", 50)}
      <Toggle
        label="Greet you by name in this app"
        isOn={preferences.isGreetingByName}
        onChange={(isGreetingByName) => {
          store.setPreferences({ isGreetingByName });
        }}
      />
      <Choice
        label="What best describes your work?"
        value={preferences.work}
        options={[
          { id: "", label: "Not set" },
          ...WORKS.map((work) => ({ id: work, label: work })),
        ]}
        onChange={(work) => {
          store.setPreferences({ work });
        }}
      />
      <h3>Signed in with Claude Code</h3>
      {account === null ? (
        <p className={styles["note"]} role="status">
          Asking Claude Code…
        </p>
      ) : !account.isSignedIn ? (
        <p className={styles["note"]}>
          Not signed in. Run claude in a terminal to sign in.
        </p>
      ) : (
        <>
          <Detail title="Email" value={account.email} />
          <Detail title="Organization" value={account.organization} />
          {account.organizationId !== null && (
            <Row title="Organization ID">
              <span className={styles["value"]}>
                {account.organizationId}
                <CopyButton
                  text={account.organizationId}
                  label="Copy organization ID"
                  onCopy={store.copy}
                />
              </span>
            </Row>
          )}
          <Detail title="Plan" value={capitalised(account.plan)} />
        </>
      )}
      <Row
        title="Security, devices and billing"
        hint="Two-step verification, where you're logged in and deleting the account are managed on claude.ai."
      >
        <button
          type="button"
          onClick={() => {
            store.openLink(ACCOUNT_PAGE);
          }}
        >
          Open claude.ai
        </button>
      </Row>
    </>
  );
}

function Detail(props: {
  readonly title: string;
  readonly value: string | null;
}) {
  if (props.value === null) return null;
  return (
    <Row title={props.title}>
      <span className={styles["value"]}>{props.value}</span>
    </Row>
  );
}

const capitalised = (text: string | null) =>
  text === null ? null : text.charAt(0).toUpperCase() + text.slice(1);
