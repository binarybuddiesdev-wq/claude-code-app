import type { AppErrorCode, Result } from "../../shared/errors";
import type { Api } from "../../shared/ipc";
import type { SkillsStatus } from "../../shared/skills";
import { createStore } from "./create-store";

export interface SkillsState {
  /** Null until the first answer. */
  readonly status: SkillsStatus | null;
  /** A download or an install is under way. */
  readonly isBusy: boolean;
  readonly error: AppErrorCode | null;
}

/** F40. */
export function createSkillsStore(api: Api) {
  const store = createStore<SkillsState>({
    status: null,
    isBusy: false,
    error: null,
  });
  const { getState, setState } = store;

  /** Goes up with each question and change, so no late question undoes a newer answer. */
  let asked = 0;

  function take(answer: Result<SkillsStatus>): void {
    if (answer.ok) setState({ status: answer.value, error: null });
    else setState({ error: answer.error.code });
  }

  /** Only a question may be dropped: a newer one, or a change, has overtaken it. */
  async function load(isFresh: boolean): Promise<void> {
    const mine = ++asked;
    const answer = await api.skills.status(isFresh);
    if (mine === asked) take(answer);
  }

  /** What a change answers, or why it failed, is always shown. */
  async function change(
    ask: () => Promise<Result<SkillsStatus>>,
  ): Promise<boolean> {
    const answer = await ask();
    asked += 1;
    take(answer);
    return answer.ok;
  }

  async function install(
    ask: () => Promise<Result<SkillsStatus>>,
  ): Promise<void> {
    if (getState().isBusy) return;
    setState({ isBusy: true, error: null });
    if (!(await change(ask))) {
      // Part of it may have been installed: show what is there, and keep the reason.
      const { error } = getState();
      await load(true);
      setState({ error });
    }
    setState({ isBusy: false });
  }

  return {
    ...store,
    load: (isFresh = false) => void load(isFresh),
    setUp: () => void install(() => api.skills.setUp()),
    add: (id: string) => void install(() => api.skills.add(id)),
    // Never waits: it must work while something is being installed or updated.
    decline: () => void change(() => api.skills.decline()),
  };
}

export type SkillsStore = ReturnType<typeof createSkillsStore>;
