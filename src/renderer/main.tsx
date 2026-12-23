import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { windowApi } from "./api";
import { App } from "./app/App";
import { createAppStore } from "./stores/app-store";
import "./styles/tokens.css";
import "./styles/base.css";

const container = document.getElementById("root");
if (container === null) {
  throw new Error("index.html has no #root element");
}
const store = createAppStore(
  windowApi(),
  (flush) => {
    requestAnimationFrame(flush);
  },
  window.localStorage,
);
void store.start();
createRoot(container).render(
  <StrictMode>
    <App store={store} />
  </StrictMode>,
);
