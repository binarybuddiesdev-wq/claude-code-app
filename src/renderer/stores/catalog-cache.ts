import { z } from "zod";
import { EFFORT_LEVELS, type Catalog } from "../../shared/chat";

export type Keep = Pick<Storage, "getItem" | "setItem">;

const KEY = "catalog";
const Saved = z.object({
  models: z.array(
    z.object({
      value: z.string(),
      name: z.string(),
      effortLevels: z.array(z.enum(EFFORT_LEVELS)),
      isOlder: z.boolean().optional(),
    }),
  ),
  defaultModel: z.string().optional(),
  defaultEffort: z.enum(EFFORT_LEVELS).optional(),
});

/** The model names of the last run, so versions show before Claude Code starts. */
export function readCatalog(keep: Keep): Catalog | undefined {
  try {
    const saved = Saved.safeParse(JSON.parse(keep.getItem(KEY) ?? "null"));
    if (!saved.success) return undefined;
    const { models, defaultModel, defaultEffort } = saved.data;
    return {
      models: models.map(({ isOlder, ...model }) =>
        isOlder === undefined ? model : { ...model, isOlder },
      ),
      ...(defaultModel === undefined ? {} : { defaultModel }),
      ...(defaultEffort === undefined ? {} : { defaultEffort }),
    };
  } catch {
    // A damaged entry is the same as none; the next answer replaces it.
    return undefined;
  }
}

export const writeCatalog = (keep: Keep, catalog: Catalog): void => {
  keep.setItem(KEY, JSON.stringify(catalog));
};
