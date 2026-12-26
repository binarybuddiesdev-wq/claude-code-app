import { err, ok, type Result } from "../../shared/errors";
import type { SkillGroup, SkillsStatus } from "../../shared/skills";
import type {
  Clock,
  Dialogs,
  Logger,
  SkillSource,
  SkillsStore,
} from "../ports";

const DAY = 24 * 60 * 60 * 1000;

type SourceState = Extract<
  Awaited<ReturnType<SkillSource["read"]>>,
  { ok: true }
>["value"];

export interface SkillsDependencies {
  readonly source: SkillSource;
  readonly store: SkillsStore;
  readonly dialogs: Pick<Dialogs, "confirm">;
  readonly clock: Clock;
  readonly logger: Logger;
  readonly hasGit: () => Promise<boolean>;
  /** A process already started still has the old skills. */
  readonly onChanged: () => Promise<void>;
}

/** A group that is more than skills is said to be, whatever its author writes. */
const described = (groups: readonly SkillGroup[]) =>
  groups
    .map(
      (each) =>
        `• ${each.name}: ${each.description}${each.isPlain ? "" : "\n  Also adds parts that run by themselves, such as hooks or servers."}`,
    )
    .join("\n\n");

/** F40: what is fetched and installed, and only as far as the user agreed (S48). */
export class SkillsService {
  private last: Promise<unknown> = Promise.resolve();
  /** What the source last said, so that a screen does not start processes each time. */
  private seen: SourceState | undefined;
  private declines = 0;

  constructor(private readonly deps: SkillsDependencies) {}

  async status(isFresh = false): Promise<Result<SkillsStatus>> {
    const { choice, offered, updatedAt } = await this.deps.store.get();
    const hasGit = await this.deps.hasGit();
    const said = {
      choice,
      hasGit,
      ...(updatedAt === undefined ? {} : { updatedAt }),
    };
    // Nothing is asked of Claude Code before the user has agreed.
    if (choice !== "on") return ok({ ...said, groups: [] });
    const read =
      !isFresh && this.seen !== undefined ? ok(this.seen) : await this.read();
    // Still an answer, so that the choice can be taken back.
    if (!read.ok) return ok({ ...said, groups: [], isUnreadable: true });
    if (!read.value.isAdded) {
      return ok({ ...said, groups: [], isMissing: true });
    }
    const groups = read.value.groups.map((group) => ({
      ...group,
      isNew: !group.isInstalled && !offered.includes(group.name),
    }));
    return ok({ ...said, groups });
  }

  /** The user's "Add": downloads the source, says what is in it, installs on a yes. */
  setUp(): Promise<Result<SkillsStatus>> {
    const declinedBefore = this.declines;
    return this.inTurn(async () => {
      const { source, store, dialogs } = this.deps;
      if (!(await this.deps.hasGit())) {
        return err("GIT_MISSING", "Git is not installed");
      }
      let read = await this.read();
      if (read.ok && !read.value.isAdded) {
        const added = await source.add();
        if (!added.ok) return added;
        read = await this.read();
      }
      if (!read.ok) return read;
      // "Not now" while it downloaded: no question after that.
      if (this.declines !== declinedBefore) return this.status();
      const { groups } = read.value;
      if (groups.length === 0) {
        return err("CHANGE_FAILED", "The source holds no skills");
      }
      const isConfirmed = await dialogs.confirm({
        message: "Install Anthropic's skills?",
        detail: `${described(groups)}\n\nThey work in every chat and in the terminal. The app has Claude Code update them once a day, and Claude Code may also update them itself. Skills can tell Claude to run programs on this PC.`,
        action: "Install",
      });
      if (!isConfirmed) {
        const saved = await store.save({ choice: "declined" });
        return saved.ok ? this.status() : saved;
      }
      // Kept before installing: what did get installed is then updated and shown.
      const saved = await store.save({
        choice: "on",
        offered: groups.map((each) => each.name),
      });
      if (!saved.ok) return saved;
      for (const group of groups.filter((each) => !each.isInstalled)) {
        const installed = await source.install(group.id);
        if (!installed.ok) {
          await this.changed();
          return installed;
        }
      }
      const now = this.deps.clock.now().toISOString();
      await store.save({ checkedAt: now, updatedAt: now });
      await this.changed();
      return this.status();
    });
  }

  /**
   * "Not now", and later "Stop updating". It does not wait its turn: it must hold even
   * while an update runs or if the app is closed.
   */
  async decline(): Promise<Result<SkillsStatus>> {
    this.declines += 1;
    const saved = await this.deps.store.save({ choice: "declined" });
    return saved.ok ? this.status() : saved;
  }

  /** One group the user does not have yet. */
  add(id: string): Promise<Result<SkillsStatus>> {
    return this.inTurn(async () => {
      const { source, store, dialogs } = this.deps;
      const { choice, offered } = await store.get();
      if (choice !== "on") return err("NOT_FOUND", "Skills are not set up");
      // Asked anew: it may have been installed elsewhere since it was last listed.
      const read = await this.read();
      if (!read.ok) return read;
      // Only an id the source itself lists is installed (S16).
      const group = read.value.groups.find((each) => each.id === id);
      if (group === undefined) return err("NOT_FOUND", "No such skills");
      if (group.isInstalled) return this.status();
      const isConfirmed = await dialogs.confirm({
        message: "Install these skills?",
        detail: `${described([group])}\n\nSkills can tell Claude to run programs on this PC.`,
        action: "Install",
      });
      // Asked is answered: a "no" is not asked again, and Plugins still has it.
      const saved = await store.save({
        offered: [...new Set([...offered, group.name])],
      });
      if (!saved.ok) return saved;
      if (!isConfirmed) return this.status();
      const installed = await source.install(id);
      if (!installed.ok) return installed;
      await this.changed();
      return this.status();
    });
  }

  /** At most once a day, and only once the user has agreed. */
  update(): Promise<void> {
    return this.inTurn(async () => {
      const { source, store, clock, logger } = this.deps;
      const { choice, checkedAt } = await store.get();
      if (choice !== "on") return;
      const now = clock.now();
      if (
        checkedAt !== undefined &&
        now.getTime() - Date.parse(checkedAt) < DAY
      ) {
        return;
      }
      // Saved before trying: a failure waits for tomorrow too.
      const tried = await store.save({ checkedAt: now.toISOString() });
      if (!tried.ok || !(await this.deps.hasGit())) return;
      const fail = (code: string) => {
        logger.warn("skills.update_failed", { code });
      };
      // Seen to be Anthropic's before it is asked to fetch anything.
      const before = await this.read();
      if (!before.ok) {
        fail(before.error.code);
        return;
      }
      if (!before.value.isAdded) return;
      const refreshed = await source.refresh();
      const read = refreshed.ok ? await this.read() : refreshed;
      if (!read.ok) {
        fail(read.error.code);
        return;
      }
      let isChanged = false;
      let isWhole = true;
      // A group that declares more than skills waits for a click (S48).
      const groups = read.value.groups.filter(
        (each) => each.isInstalled && each.isPlain,
      );
      // Nothing to update is not an update, so the date stays as it was.
      if (groups.length === 0) isWhole = false;
      for (const group of groups) {
        // "Stop updating" may have been clicked while the one before ran.
        if ((await store.get()).choice !== "on") {
          isWhole = false;
          break;
        }
        const updated = await source.update(group.id);
        if (!updated.ok) {
          isWhole = false;
          fail(updated.error.code);
        } else if (updated.value) isChanged = true;
      }
      if (isWhole) await store.save({ updatedAt: now.toISOString() });
      if (isChanged) await this.changed();
    });
  }

  private async read(): Promise<Result<SourceState>> {
    const read = await this.deps.source.read();
    if (read.ok) this.seen = read.value;
    return read;
  }

  private async changed(): Promise<void> {
    this.seen = undefined;
    await this.deps.onChanged();
  }

  /** One change at a time. */
  private inTurn<T>(task: () => Promise<T>): Promise<T> {
    const run = this.last.then(task, task);
    this.last = run.catch(() => undefined);
    return run;
  }
}
