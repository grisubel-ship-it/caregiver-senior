// Gruppo di cura: il codice salvato sul telefono viene inviato a ogni richiesta
import axios from "axios";
import { toast } from "sonner";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;
const KEY = "cgsenior.group_code";
const OPEN_EXACT = ["/", "/groups", "/groups/join"];
const OPEN = ["/admin", "/access", "/conventions", "/subscription", "/crash-reports", "/app-version", "/flyer"];

export const getGroupCode = () => localStorage.getItem(KEY) || "";
export const setGroupCode = (code) => localStorage.setItem(KEY, code);

const CODE_RE = "[A-Za-z0-9]{4}(?:-[A-Za-z0-9]{4}){3}";
export const isGroupCode = (v) => new RegExp(`^${CODE_RE}$`).test(v || "");
export const inviteLink = (code) => `${process.env.REACT_APP_BACKEND_URL}/g/#${code}`;
export const inviteText = (code) =>
  `Ti invito nel gruppo di cura su Caregiver Senior. Tocca il link per entrare:\n${inviteLink(code)}\n\nCodice: ${code}`;
// Riconosce https://…/g/#CODICE e caregiversync://g?k=CODICE
export function parseGroupLink(url) {
  const m = new RegExp(`(?:/g/?#|//g/?\\?k=)(${CODE_RE})`).exec(url || "");
  return m ? m[1].toUpperCase() : null;
}

let creating = null;
export function ensureGroup() {
  const code = getGroupCode();
  if (code) return Promise.resolve(code);
  if (!creating) {
    creating = axios.post(`${API}/groups`).then(({ data }) => {
      setGroupCode(data.code);
      return data.code;
    }).catch((e) => {
      // Server non ancora aggiornato ai gruppi: si prosegue senza codice
      if (e?.response?.status === 404) return "";
      throw e;
    }).finally(() => { creating = null; });
  }
  return creating;
}

export async function joinGroup(code) {
  const { data } = await axios.post(`${API}/groups/join`, { code });
  setGroupCode(code.trim().toUpperCase());
  return data;
}

export async function rotateGroupCode() {
  const { data } = await axios.post(`${API}/groups/me/rotate`);
  setGroupCode(data.code);
  return data.code;
}

let warned = false;
export function installGroupAuth() {
  axios.interceptors.request.use(async (config) => {
    const url = config.url || "";
    if (!url.startsWith(API)) return config;
    const path = url.slice(API.length);
    if (OPEN_EXACT.includes(path) || OPEN.some((p) => path === p || path.startsWith(`${p}/`) || path.startsWith(`${p}?`))) return config;
    const code = await ensureGroup();
    if (code) config.headers["X-Care-Group"] = code;
    return config;
  });
  axios.interceptors.response.use((r) => r, (err) => {
    if (err?.response?.status === 401 && err.response.data?.detail?.code === "group_invalid" && !warned) {
      warned = true;
      toast.error("Il codice del gruppo di cura non è più valido. Inserisci quello nuovo nelle Impostazioni.", { duration: 10000 });
    }
    return Promise.reject(err);
  });
}
