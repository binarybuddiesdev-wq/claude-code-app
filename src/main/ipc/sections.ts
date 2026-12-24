import {
  CHANNELS,
  ChatSectionRequestSchema,
  NoRequestSchema,
  SectionIdRequestSchema,
  SectionMoveRequestSchema,
  SectionSaveRequestSchema,
} from "../../shared/ipc";
import type { SectionService } from "../services/section-service";
import type { Handle } from "./register";

export function registerSectionChannels(
  handle: Handle,
  sections: SectionService,
): void {
  handle(CHANNELS.sectionsList, NoRequestSchema, () => sections.list());
  handle(CHANNELS.sectionsSave, SectionSaveRequestSchema, (draft) =>
    sections.save(draft),
  );
  handle(CHANNELS.sectionsMove, SectionMoveRequestSchema, (request) =>
    sections.move(request.sectionId, request.by),
  );
  handle(CHANNELS.sectionsDelete, SectionIdRequestSchema, ({ sectionId }) =>
    sections.remove(sectionId),
  );
  handle(CHANNELS.chatsSetSection, ChatSectionRequestSchema, (request) =>
    sections.put(request.chatId, request.sectionId),
  );
}
