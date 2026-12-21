import { useEffect, useState } from "react";
import axios from "axios";
import { Capacitor } from "@capacitor/core";
import { Download, ShieldCheck, X } from "lucide-react";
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

// Schermata bloccante: la versione installata è più vecchia di quella minima richiesta dal server
export const UpdateRequired = () => {
  const [req, setReq] = useState(null);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const p = Capacitor.getPlatform();
    Promise.all([import("@capacitor/app").then(({ App }) => App.getInfo()), axios.get(`${API}/app-version`)])
      .then(([info, { data }]) => {
        const min = data[`${p}_min_version`];
        if (min && isNewer(min, info.version)) setReq({ min, current: info.version, url: data[`${p}_url`] });
      })
      .catch(() => {});
  }, []);

  if (!req) return null;
  return (
    <div className="fixed inset-0 z-[100] bg-[#F8F7F2] flex items-center justify-center p-6" data-testid="update-required-screen">
      <div className="max-w-sm text-center space-y-4">
        <div className="w-16 h-16 rounded-2xl bg-teal-600 mx-auto grid place-items-center"><Download size={30} className="text-white" /></div>
        <h1 className="text-2xl font-semibold text-stone-900">Aggiorna Caregiver Senior</h1>
        <p className="text-base text-stone-700" data-testid="update-required-text">
          Questa versione ({req.current}) non è più supportata. Installa la versione {req.min} o successiva per continuare.
        </p>
        <p className="text-sm text-stone-600 flex items-start gap-2 text-left rounded-xl bg-white border border-stone-200 p-3">
          <ShieldCheck size={18} className="text-teal-700 shrink-0 mt-0.5" />
          I tuoi assistiti, il diario e i documenti sono al sicuro: li ritrovi dopo l'aggiornamento.
        </p>
        {req.url ? (
          <Button size="lg" className="w-full" onClick={() => window.open(req.url, "_system")} data-testid="update-required-btn">Aggiorna ora</Button>
        ) : (
          <p className="text-sm text-stone-600" data-testid="update-required-no-url">Apri lo store e aggiorna l'app.</p>
        )}
      </div>
    </div>
  );
};
