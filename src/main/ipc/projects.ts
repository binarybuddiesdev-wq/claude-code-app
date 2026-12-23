import {
  CHANNELS,
  NoRequestSchema,
  ProjectIdRequestSchema,
  ProjectSaveRequestSchema,
} from "../../shared/ipc";
import type { ProjectService } from "../services/project-service";
import type { Handle } from "./register";

export function registerProjectChannels(
  handle: Handle,
  projects: ProjectService,
): void {
  handle(CHANNELS.projectsList, NoRequestSchema, () => projects.list());
  handle(CHANNELS.projectsSave, ProjectSaveRequestSchema, (draft) =>
    projects.save(draft),
  );
  handle(CHANNELS.projectsDelete, ProjectIdRequestSchema, ({ projectId }) =>
    projects.delete(projectId),
  );
}
