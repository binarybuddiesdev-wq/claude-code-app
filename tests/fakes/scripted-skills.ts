import type { SkillSource } from "../../src/main/ports";
import { ok } from "../../src/shared/errors";
import type { SkillGroup } from "../../src/shared/skills";

const group = (name: string, description: string): SkillGroup => ({
  id: `${name}@anthropic-agent-skills`,
  name,
  description,
  isInstalled: false,
  isPlain: true,
});

/** Anthropic's source in memory, for the end-to-end build and the service's tests. */
export function scriptedSkills(): SkillSource & {
  readonly calls: string[];
  groups: SkillGroup[];
  isAdded: boolean;
} {
  const calls: string[] = [];
  const done = (call: string) => {
    calls.push(call);
    return Promise.resolve(ok(undefined));
  };
  const source = {
    calls,
    isAdded: false,
    groups: [group("document-skills", "Word, PDF, PowerPoint and Excel")],
    read: () =>
      Promise.resolve(
        ok({
          isAdded: source.isAdded,
          groups: source.isAdded ? source.groups : [],
        }),
      ),
    add: () => {
      source.isAdded = true;
      return done("add");
    },
    refresh: () => done("refresh"),
    install: (id: string) => {
      source.groups = source.groups.map((each) =>
        each.id === id ? { ...each, isInstalled: true } : each,
      );
      return done(`install ${id}`);
    },
    update: (id: string) => {
      calls.push(`update ${id}`);
      return Promise.resolve(ok(true));
    },
    dispose: () => Promise.resolve(),
  };
  return source;
}
