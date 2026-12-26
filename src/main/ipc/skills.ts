import {
  CHANNELS,
  NoRequestSchema,
  ReportedRequestSchema,
  SkillsAddSchema,
} from "../../shared/ipc";
import type { SkillsService } from "../services/skills-service";
import type { Handle } from "./register";

export function registerSkillChannels(
  handle: Handle,
  skills: SkillsService,
): void {
  handle(CHANNELS.skillsStatus, ReportedRequestSchema, ({ isFresh }) =>
    skills.status(isFresh),
  );
  handle(CHANNELS.skillsSetUp, NoRequestSchema, () => skills.setUp());
  handle(CHANNELS.skillsDecline, NoRequestSchema, () => skills.decline());
  handle(CHANNELS.skillsAdd, SkillsAddSchema, ({ id }) => skills.add(id));
}
