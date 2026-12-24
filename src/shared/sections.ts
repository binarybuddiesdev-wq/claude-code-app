import { z } from "zod";

export const SectionSchema = z
  .object({ sectionId: z.uuid(), name: z.string() })
  .readonly();
/** A heading of the user's own in the sidebar (F32). */
export type Section = z.infer<typeof SectionSchema>;

export const SECTION_NAME_LENGTH = 50;
const MAX_SECTIONS = 50;

/** Why a section cannot be called this; a null id is a new one. */
export function sectionNameProblem(
  name: string,
  sectionId: string | null,
  sections: readonly Section[],
): string | undefined {
  const isTaken = sections.some(
    (each) =>
      each.sectionId !== sectionId &&
      each.name.toLowerCase() === name.toLowerCase(),
  );
  if (isTaken) return "There is already a section with that name.";
  return sectionId === null && sections.length >= MAX_SECTIONS
    ? `There can be up to ${String(MAX_SECTIONS)} sections.`
    : undefined;
}
