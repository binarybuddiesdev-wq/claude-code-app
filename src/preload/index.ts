import { contextBridge } from "electron";
import type { Api } from "../shared/ipc";

// S14: only the typed Api object is exposed; never ipcRenderer or a generic invoke.
const api: Api = {};

contextBridge.exposeInMainWorld("claudeCodeApp", api);
