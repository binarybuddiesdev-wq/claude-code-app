// S47: an Excel file is read here, apart from the window, which can end it: a crafted
// file can make the library work, or set memory aside, without end.
import { sheetsOf } from "./sheets";

self.onmessage = (event: MessageEvent<Uint8Array>) => {
  try {
    self.postMessage({ sheets: sheetsOf(event.data) });
  } catch {
    self.postMessage({ sheets: null });
  }
};
