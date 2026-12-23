import { useState } from "react";
import type { ChatSummary, Project, ProjectDraft } from "../../../shared/ipc";
import { Dialog } from "../../ui/Dialog";
import { ago } from "../chats/ago";
import type { FolderActions } from "../folders/folder-actions";
import { ProjectForm } from "./ProjectForm";
import styles from "./projects.module.css";

export function ProjectPage(props: {
  readonly project: Project;
  readonly chats: readonly ChatSummary[];
  readonly onOpenChat: (chatId: string) => void;
  readonly onNewChat: (project: Project) => void;
  readonly folders: FolderActions;
  readonly onSave: (draft: ProjectDraft) => Promise<Project | undefined>;
  readonly onDelete: (projectId: string) => void;
}) {
  const { project } = props;
  const [isEditing, setEditing] = useState(false);
  const [isDeleting, setDeleting] = useState(false);
  const chats = props.chats.filter(
    (chat) => chat.projectId === project.projectId && !chat.isArchived,
  );
  const now = new Date();
  return (
    <main className={styles["page"]} data-scroll>
      <div className={styles["column"]}>
        <div className={styles["heading"]}>
          <h1>{project.name}</h1>
          <button
            type="button"
            onClick={() => {
              setEditing(!isEditing);
            }}
          >
            Edit
          </button>
          <button
            type="button"
            onClick={() => {
              setDeleting(true);
            }}
          >
            Delete
          </button>
          <button
            type="button"
            className={styles["primary"]}
            onClick={() => {
              props.onNewChat(project);
            }}
          >
            New chat
          </button>
        </div>
        {isEditing ? (
          <ProjectForm
            project={project}
            submit="Save"
            folders={props.folders}
            onSave={(draft) => {
              void props.onSave(draft).then((saved) => {
                if (saved !== undefined) setEditing(false);
              });
            }}
            onCancel={() => {
              setEditing(false);
            }}
          />
        ) : (
          <div className={styles["about"]}>
            <p title={project.folder?.path}>
              {project.folder?.path ?? "No folder"}
            </p>
            {project.instructions !== "" && <pre>{project.instructions}</pre>}
          </div>
        )}
        <ul className={styles["rows"]}>
          {chats.map((chat) => (
            <li key={chat.chatId}>
              <button
                type="button"
                onClick={() => {
                  props.onOpenChat(chat.chatId);
                }}
              >
                <span>{chat.title}</span>
                <time dateTime={chat.updatedAt}>
                  {ago(chat.updatedAt, now)}
                </time>
              </button>
            </li>
          ))}
        </ul>
        {chats.length === 0 && (
          <p className={styles["empty"]}>No chats in this project yet</p>
        )}
      </div>
      {isDeleting && (
        <Dialog
          title="Delete project?"
          confirm="Delete"
          isEscapable
          onConfirm={() => {
            props.onDelete(project.projectId);
          }}
          onCancel={() => {
            setDeleting(false);
          }}
        >
          <p>{project.name} is removed. Its chats are kept.</p>
        </Dialog>
      )}
    </main>
  );
}
