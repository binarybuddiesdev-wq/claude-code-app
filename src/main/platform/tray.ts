import { Menu, Tray, type NativeImage } from "electron";

/** The tray icon: a click opens the app, the menu also quits it. */
export function addTrayIcon(
  icon: NativeImage,
  on: { readonly open: () => void; readonly quit: () => void },
): () => void {
  const tray = new Tray(icon);
  tray.setToolTip("Claude Code App");
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: "Open Claude Code App", click: on.open },
      { label: "Quit", click: on.quit },
    ]),
  );
  tray.on("click", on.open);
  return () => {
    tray.destroy();
  };
}
