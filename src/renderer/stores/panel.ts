import type { Attachment } from "../../shared/chat";

/** A file Claude made (F41), the text file of a step (F47), or the outputs (F48). */
export type PanelTab = { readonly key: string; readonly name: string } & (
  | { readonly item: Attachment }
  | { readonly toolUseId: string }
  | { readonly isOutputs: true }
);

export interface Panel {
  readonly chatId: string;
  readonly tabs: readonly PanelTab[];
  readonly active: string;
  /** Over the chat as well. */
  readonly isWide: boolean;
  /** A card came to wait: where the panel would cover it, the panel stays back. */
  readonly isSetAside?: boolean;
}

export const MAX_TABS = 8;

export const madeTab = (item: Attachment): PanelTab => ({
  key: item.attachmentId,
  name: item.name,
  item,
});

export const OUTPUTS_TAB: PanelTab = {
  key: "outputs",
  name: "Environment and outputs",
  isOutputs: true,
};

export const fileTab = (toolUseId: string, path: string): PanelTab => ({
  key: `file:${path}`,
  name: path.split(/[\\/]/).at(-1) ?? path,
  toolUseId,
});

export function openTab(
  panel: Panel | null,
  chatId: string,
  tab: PanelTab,
): Panel {
  const open = panel?.chatId === chatId ? panel : undefined;
  const before = open?.tabs ?? [];
  const tabs = before.some((each) => each.key === tab.key)
    ? before.map((each) => (each.key === tab.key ? tab : each))
    : [...before, tab].slice(-MAX_TABS);
  return { chatId, tabs, active: tab.key, isWide: open?.isWide ?? false };
}

/** Without the shown tab; null when it was the only one. */
export function closeTab(panel: Panel): Panel | null {
  const at = panel.tabs.findIndex((each) => each.key === panel.active);
  const tabs = panel.tabs.filter((each) => each.key !== panel.active);
  const next = tabs[Math.min(at, tabs.length - 1)];
  return next === undefined ? null : { ...panel, tabs, active: next.key };
}
