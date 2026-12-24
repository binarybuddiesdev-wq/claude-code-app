import { z } from "zod";
import type { PluginCache } from "../ports";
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
});

/** `plugin-cache.json`: only a copy, so an unreadable one is simply asked for again. */
export function createPluginCache(file: string): PluginCache {
  const inTurn = createQueue();
  const read = async () => {
    const found = await readJson(file, Cache, {});
    return found.ok ? found.value : {};
  };
  return {
    read: () => inTurn(read),
    write: (part) =>
      inTurn(async () => {
        await writeJson(file, { ...(await read()), ...part });
      }),
  };
}
