import type { AppErrorCode } from "../../shared/errors";
import type {
  Api,
  DiscoverList,
  InstalledList,
  PluginAddition,
  PluginChange,
  Reported,
} from "../../shared/ipc";
import { createStore } from "./create-store";

export interface PluginState {
  /** Each null until its first answer. */
  readonly installed: InstalledList | null;
  readonly discover: DiscoverList | null;
  readonly reported: Reported | null;
  readonly query: string;
  /** The item being changed, so its buttons wait. */
  readonly busy: string | null;
  /** What is shown is the last answer, and a new one is on its way. */
  readonly isUpdating: boolean;
  readonly error: AppErrorCode | null;
}

/** F20. The two lists arrive on their own, so neither waits for the other. */
export function createPluginStore(api: Api) {
  const store = createStore<PluginState>({
    installed: null,
    discover: null,
    reported: null,
    query: "",
    busy: null,
    isUpdating: false,
    error: null,
  });
  const { getState, setState } = store;

  let isAsking = false;
  /** The kept answer has been checked against Claude Code since the app opened. */
  let isConfirmed = false;

  async function loadInstalled(isFresh: boolean): Promise<void> {
    const listed = await api.plugins.list(isFresh);
    if (listed.ok) setState({ installed: listed.value });
    else setState({ error: listed.error.code });
  }

  async function loadDiscover(isFresh: boolean): Promise<void> {
    const { query } = getState();
    const listed = await api.plugins.discover(query, isFresh);
    // A later keystroke has its own answer on the way.
    if (getState().query !== query) return;
    if (listed.ok) setState({ discover: listed.value });
    else setState({ error: listed.error.code });
  }

  async function loadReported(isFresh: boolean): Promise<boolean> {
    const reported = await api.plugins.reported(isFresh);
    if (reported.ok) setState({ reported: reported.value });
    else setState({ error: reported.error.code });
    return reported.ok;
  }

  /** The last answer at once, then what is true now. */
  async function load(): Promise<void> {
    setState({ error: null, isUpdating: true });
    await Promise.all(
      [loadInstalled, loadDiscover, loadReported].map(async (part) => {
        // Together: with nothing kept yet, both then share one ask.
        await Promise.all([part(false), part(true)]);
      }),
    );
    setState({ isUpdating: false });
  }

  async function add(wanted: PluginAddition): Promise<void> {
    if (getState().busy !== null) return;
    setState({ busy: wanted.url, error: null });
    const added = await api.plugins.add(wanted);
    if (added.ok && added.value) {
      await (wanted.kind === "connector"
        ? loadReported(true)
        : loadDiscover(true));
    }
    setState({
      busy: null,
      error: added.ok ? getState().error : added.error.code,
    });
  }

  async function change(wanted: PluginChange): Promise<void> {
    if (getState().busy !== null) return;
    setState({ busy: wanted.id, error: null });
    const done = await api.plugins.change(wanted);
    if (wanted.kind === "connector") await loadReported(true);
    else {
      await loadInstalled(true);
      // Installing and uninstalling move it between the two lists.
      await loadDiscover(true);
    }
    setState({
      busy: null,
      error: done.ok ? getState().error : done.error.code,
    });
  }

  return {
    ...store,
    load: () => void load(),
    /**
     * For the "/" and "+" menus (F23): the kept answer at once, and once per run what
     * is true now, or they would go on offering what has been removed.
     */
    loadCommands: () => {
      if (isAsking) return;
      isAsking = true;
      void (async () => {
        await loadReported(false);
        if (!isConfirmed) isConfirmed = await loadReported(true);
        isAsking = false;
      })();
    },
    add: (wanted: PluginAddition) => void add(wanted),
    change: (wanted: PluginChange) => void change(wanted),
    search: (query: string) => {
      setState({ query });
      void loadDiscover(false);
    },
  };
}

export type PluginStore = ReturnType<typeof createPluginStore>;
