import { useEffect, useState } from "react";
import axios from "axios";
import { Capacitor } from "@capacitor/core";
import { Download, X } from "lucide-react";
import { Button } from "@/components/ui/button";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;
const DISMISS_KEY = "update_dismissed";

const isNewer = (latest, current) => {
  const a = latest.split(".").map(Number);
  const b = current.split(".").map(Number);
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if ((a[i] || 0) !== (b[i] || 0)) return (a[i] || 0) > (b[i] || 0);
  }
  return false;
};

export const UpdateBanner = () => {
  const [update, setUpdate] = useState(null);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const p = Capacitor.getPlatform();
    Promise.all([import("@capacitor/app").then(({ App }) => App.getInfo()), axios.get(`${API}/app-version`)])
      .then(([info, { data }]) => {
        const latest = data[`${p}_version`];
        const url = data[`${p}_url`];
        if (latest && url && isNewer(latest, info.version) && localStorage.getItem(DISMISS_KEY) !== latest) {
          setUpdate({ latest, url });
        }
      })
      .catch(() => {});
  }, []);

  if (!update) return null;

  const dismiss = () => {
    localStorage.setItem(DISMISS_KEY, update.latest);
    setUpdate(null);
  };

  return (
    <div className="mb-4 flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3" data-testid="update-banner">
      <Download size={20} className="text-emerald-700 shrink-0" />
      <p className="text-sm text-emerald-900 flex-1" data-testid="update-banner-text">
        È disponibile la versione <b>{update.latest}</b>, con correzioni e novità.
      </p>
      <Button size="sm" onClick={() => window.open(update.url, "_system")} data-testid="update-banner-btn">Aggiorna</Button>
      <button onClick={dismiss} aria-label="Chiudi" className="text-emerald-700" data-testid="update-banner-dismiss"><X size={18} /></button>
    </div>
  );
};
