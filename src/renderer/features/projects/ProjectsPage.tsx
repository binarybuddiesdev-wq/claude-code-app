import { useState } from "react";
import type { Project, ProjectDraft } from "../../../shared/ipc";
import { Icon } from "../../ui/icons";
import { ago } from "../chats/ago";
import type { FolderActions } from "../folders/folder-actions";
import { ProjectForm } from "./ProjectForm";
import styles from "./projects.module.css";

/** F19. */
export function ProjectsPage(props: {
  readonly projects: readonly Project[];
  readonly onOpen: (projectId: string) => void;
  readonly folders: FolderActions;
  readonly onSave: (draft: ProjectDraft) => Promise<Project | undefined>;
}) {
  const [isAdding, setAdding] = useState(false);
  const now = new Date();
  return (
    <main className={styles["page"]} data-scroll>
      <div className={styles["column"]}>
        <div className={styles["heading"]}>
          <h1>Projects</h1>
          {!isAdding && (
            <button
              type="button"
              className={styles["primary"]}
              onClick={() => {
                setAdding(true);
              }}
            >
              New project
            </button>
          )}
        </div>
        {isAdding && (
          <ProjectForm
            submit="Create project"
            folders={props.folders}
            onSave={(draft) => {
              void props.onSave(draft).then((saved) => {
                if (saved !== undefined) props.onOpen(saved.projectId);
              });
            }}
            onCancel={() => {
              setAdding(false);
            }}
          />
        )}
        <ul className={styles["cards"]}>
          {props.projects.map((project) => (
            <li key={project.projectId}>
              <button
                type="button"
                onClick={() => {
                  props.onOpen(project.projectId);
                }}
              >
                <Icon name="project" />
                <span>
                  <strong>{project.name}</strong>
                  <time dateTime={project.updatedAt}>
                    {ago(project.updatedAt, now)}
                  </time>
                </span>
              </button>
            </li>
          ))}
        </ul>
        {props.projects.length === 0 && !isAdding && (
          <p className={styles["empty"]}>
            A project keeps a folder and instructions for its chats.
          </p>
        )}
      </div>
    </main>
  );
}
