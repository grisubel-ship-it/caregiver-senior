// Gruppo di cura: il codice salvato sul telefono viene inviato a ogni richiesta
import axios from "axios";
import { toast } from "sonner";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;
const KEY = "cgsenior.group_code";
const OPEN_EXACT = ["/", "/groups", "/groups/join"];
const OPEN = ["/admin", "/access", "/conventions", "/subscription", "/crash-reports", "/app-version", "/flyer"];

export const getGroupCode = () => localStorage.getItem(KEY) || "";
export const setGroupCode = (code) => localStorage.setItem(KEY, code);

let creating = null;
export function ensureGroup() {
  const code = getGroupCode();
  if (code) return Promise.resolve(code);
  if (!creating) {
    creating = axios.post(`${API}/groups`).then(({ data }) => {
      setGroupCode(data.code);
      return data.code;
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
    config.headers["X-Care-Group"] = await ensureGroup();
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
