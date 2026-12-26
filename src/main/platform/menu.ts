import type { MenuItemConstructorOptions } from "electron";

/**
 * The window has no menu bar; this only decides which keys Electron acts on. Without it
 * Electron's own menu applies, whose reload would drop a waiting card.
 */
export function menuTemplate(
  isPackaged: boolean,
  /** Back to the text size chosen in Settings (F27). */
  resetZoom: () => void,
): MenuItemConstructorOptions[] {
  const developing: MenuItemConstructorOptions[] = isPackaged
    ? []
    : [{ role: "reload" }, { role: "toggleDevTools" }];
  return [
    { role: "editMenu" },
    {
      label: "View",
      submenu: [
        {
          label: "Actual size",
          accelerator: "CommandOrControl+0",
          click: resetZoom,
        },
        { role: "zoomIn" },
        { role: "zoomOut" },
        { role: "togglefullscreen" },
        ...developing,
      ],
    },
  ];
}
