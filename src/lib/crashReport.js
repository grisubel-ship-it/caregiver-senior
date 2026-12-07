import axios from "axios";
import { isNative } from "@/lib/subscription";

const URL = `${process.env.REACT_APP_BACKEND_URL}/api/crash-reports`;
let sent = 0;

const send = (text) => {
  if (sent++ >= 5) return;
  axios
    .post(URL, { source: "js", device: navigator.userAgent.slice(0, 200), report: String(text).slice(0, 20000) })
    .catch(() => {});
};

// Invia al server gli errori dell'app sul telefono (solo app nativa)
export function installJsCrashReporter() {
  if (!isNative()) return;
  window.addEventListener("error", (e) => send(`${e.message}\n${e.filename}:${e.lineno}\n${e.error?.stack || ""}`));
  window.addEventListener("unhandledrejection", (e) => send(`Promise: ${e.reason?.message || ""} ${e.reason?.code || ""}\n${e.reason?.stack || ""}\n${(() => { try { return JSON.stringify(e.reason); } catch { return String(e.reason); } })()}`));
}
