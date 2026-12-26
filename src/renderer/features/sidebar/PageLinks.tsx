import { useState } from "react";
import type { Preferences } from "../../../shared/preferences";
import type { Place } from "../../stores/navigation";
import { Icon } from "../../ui/icons";
import { Menu } from "../../ui/Menu";
import { EditSidebarDialog } from "./EditSidebarDialog";
import { PAGES, type PageId } from "./pages";
import styles from "./sidebar.module.css";

export interface PageLinksProps {
  readonly page: Place["page"];
  readonly hiddenPages: Preferences["hiddenPages"];
  readonly onHidePages: (hidden: Preferences["hiddenPages"]) => void;
  readonly onShowProjects: () => void;
  readonly onShowPlugins: () => void;
  readonly onShowScheduled: () => void;
}

/** The pages of the sidebar, and "More" for those left out of it (F33). */
export function PageLinks(props: PageLinksProps) {
  const [isEditing, setEditing] = useState(false);
  const show: Record<PageId, () => void> = {
    projects: props.onShowProjects,
    scheduled: props.onShowScheduled,
    plugins: props.onShowPlugins,
  };
  const isShown = (id: PageId) =>
    id === "projects" ? props.page.startsWith("project") : props.page === id;
  const hidden = PAGES.filter(({ id }) => props.hiddenPages.includes(id));
  const isInMore = hidden.some(({ id }) => isShown(id));
  return (
    <>
      {PAGES.filter(({ id }) => !props.hiddenPages.includes(id)).map(
        ({ id, label, icon }) => (
          <button
            key={id}
            type="button"
            className={styles[isShown(id) ? "selected" : "row"]}
            aria-current={isShown(id) ? "page" : undefined}
            onClick={show[id]}
          >
            <Icon name={icon} />
            {label}
          </button>
        ),
      )}
      <div className={styles["moreRow"]}>
        <Menu
          label="More pages"
          button={
            <>
              <Icon name="ellipsis" />
              More
            </>
          }
          triggerClass={styles[isInMore ? "selected" : "row"]}
          isCurrent={isInMore}
          isFloating
          isBeside
          items={[
            ...hidden.map(({ id, label, icon }) => ({
              id,
              label,
              icon: <Icon name={icon} />,
              isAction: true,
              onSelect: show[id],
            })),
            {
              id: "edit",
              label: "Edit sidebar…",
              isAction: true,
              isSeparated: hidden.length > 0,
              onSelect: () => {
                setEditing(true);
              },
            },
          ]}
        />
      </div>
      {isEditing && (
        <EditSidebarDialog
          hiddenPages={props.hiddenPages}
          onChange={props.onHidePages}
          onClose={() => {
            setEditing(false);
          }}
        />
      )}
    </>
  );
}
