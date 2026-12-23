import { z } from "zod";
import { err, ok, type Result } from "../../shared/errors";
import type { Clock, ProjectStore, StoredProject } from "../ports";
import { createQueue } from "./in-turn";
import { readJson, writeJson } from "./json-file";

const ProjectsSchema = z.array(
  z.object({
    projectId: z.uuid(),
    name: z.string(),
    instructions: z.string(),
    folderId: z.uuid().nullable(),
    updatedAt: z.string(),
  }),
);
type Projects = readonly StoredProject[];

/** `projects.json` (02). */
export class FileProjectStore implements ProjectStore {
  private readonly inTurn = createQueue();

  constructor(
    private readonly file: string,
    private readonly clock: Clock,
  ) {}

  list(): Promise<Result<Projects>> {
    return this.inTurn(() => this.read());
  }

  async get(projectId: string): Promise<Result<StoredProject>> {
    const all = await this.list();
    if (!all.ok) return all;
    const found = all.value.find((project) => project.projectId === projectId);
    return found ? ok(found) : err("NOT_FOUND", "No such project");
  }

  save(
    draft: Parameters<ProjectStore["save"]>[0],
  ): Promise<Result<StoredProject>> {
    return this.inTurn(async () => {
      const all = await this.read();
      if (!all.ok) return all;
      const others = all.value.filter(
        (project) => project.projectId !== draft.projectId,
      );
      if (draft.projectId !== null && others.length === all.value.length) {
        return err("NOT_FOUND", "No such project");
      }
      const project = {
        ...draft,
        projectId: draft.projectId ?? crypto.randomUUID(),
        updatedAt: this.clock.now().toISOString(),
      };
      const saved = await writeJson(this.file, [...others, project]);
      return saved.ok ? ok(project) : saved;
    });
  }

  remove(projectId: string): Promise<Result<void>> {
    return this.inTurn(async () => {
      const all = await this.read();
      if (!all.ok) return all;
      const others = all.value.filter(
        (project) => project.projectId !== projectId,
      );
      return others.length === all.value.length
        ? err("NOT_FOUND", "No such project")
        : writeJson(this.file, others);
    });
  }

  private read(): Promise<Result<Projects>> {
    return readJson(this.file, ProjectsSchema, []);
  }
}
