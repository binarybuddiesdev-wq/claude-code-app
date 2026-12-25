import { z } from "zod";
import type { PluginAnswers, PluginCache, SetupStamp } from "../ports";
import { createQueue } from "./in-turn";
import { readJson, writeJson } from "./json-file";

const Installed = z.array(
  z.object({
    id: z.string(),
    version: z.string(),
    isEnabled: z.boolean(),
    scope: z.string(),
    folder: z.string().optional(),
  }),
);
const Available = z.array(
  z.object({
    id: z.string(),
    name: z.string(),
    source: z.string(),
    description: z.string(),
    installs: z.number(),
  }),
);
const Usage = z.object({
  plan: z.string().nullable(),
  limits: z.array(
    z.object({
      kind: z.enum(["session", "weekly", "other"]),
      scope: z.string().nullable(),
      percent: z.number(),
      resetsAt: z.string().nullable(),
    }),
  ),
  asOf: z.string(),
});
const Reported = z.object({
  connectors: z.array(
    z.object({
      name: z.string(),
      status: z.string(),
      canRemove: z.boolean(),
    }),
  ),
  skills: z.array(z.object({ name: z.string(), description: z.string() })),
});
const Cache = z.object({
  installed: Installed.optional(),
  available: Available.optional(),
  reported: Reported.optional(),
  usage: Usage.optional(),
  /** The setup each list was kept under. */
  setup: z
    .object({
      installed: z.string().optional(),
      available: z.string().optional(),
      reported: z.string().optional(),
    })
    .optional(),
});

/** The plan's limits have nothing to do with the setup. */
const LISTS = ["installed", "available", "reported"] as const;

/** `plugin-cache.json`: only a copy, so an unreadable one is simply asked for again. */
export function createPluginCache(
  file: string,
  stamp: SetupStamp,
): PluginCache {
  const inTurn = createQueue();
  const load = async () => {
    const found = await readJson(file, Cache, {});
    return found.ok ? found.value : {};
  };
  /** Without the stamps; with `now`, only the lists kept under that setup. */
  const answers = async (now?: string): Promise<PluginAnswers> => {
    const { installed, available, reported, usage, setup } = await load();
    const current = (list: (typeof LISTS)[number]) =>
      now === undefined || setup?.[list] === now;
    return {
      usage,
      ...(current("installed") ? { installed } : {}),
      ...(current("available") ? { available } : {}),
      ...(current("reported") ? { reported } : {}),
    };
  };
  return {
    setup: () => stamp.read(),
    read: () => inTurn(() => answers()),
    readCurrent: () => inTurn(async () => answers(await stamp.read())),
    write: (part, askedUnder) =>
      inTurn(async () => {
        const { setup, ...kept } = await load();
        const now = askedUnder ?? (await stamp.read());
        const stamped = { ...setup };
        for (const list of LISTS) {
          if (part[list] !== undefined) stamped[list] = now;
        }
        await writeJson(file, { ...kept, ...part, setup: stamped });
      }),
  };
}
