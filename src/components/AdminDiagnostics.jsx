import { useCallback, useEffect, useState } from "react";
import axios from "axios";
import { toast } from "sonner";
import { Bug, Smartphone, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;
const SOURCES = { java: "Errore app", startup: "Chiusura rilevata", js: "Errore schermata", rc: "Abbonamenti" };

const CrashRow = ({ r, i }) => (
  <details className="rounded-lg border border-stone-200 p-3" data-testid={`crash-row-${i}`}>
    <summary className="cursor-pointer text-sm flex flex-wrap items-center gap-2">
      <span className="font-medium text-stone-800">{new Date(r.created_at).toLocaleString("it-IT")}</span>
      <Badge variant="outline">{SOURCES[r.source] || r.source}</Badge>
      <span className="text-stone-500">{r.device || "dispositivo sconosciuto"}</span>
      {r.app_version && <span className="text-stone-500">· v{r.app_version}</span>}
    </summary>
    <pre className="mt-2 max-h-72 overflow-auto whitespace-pre-wrap break-all text-xs bg-stone-50 p-2 rounded">{r.report}</pre>
  </details>
);

export const CrashReportsCard = ({ auth, onAuthError }) => {
  const [items, setItems] = useState([]);

  const load = useCallback(async () => {
    try {
      const { data } = await axios.get(`${API}/admin/crash-reports?limit=50`, auth);
      setItems(data);
    } catch (err) {
      if (err?.response?.status === 401) onAuthError();
    }
  }, [auth, onAuthError]);

  useEffect(() => { load(); }, [load]);

  const clear = async () => {
    if (!window.confirm("Cancellare tutte le segnalazioni?")) return;
    await axios.delete(`${API}/admin/crash-reports`, auth);
    toast.success("Segnalazioni cancellate");
    load();
  };

  return (
    <Card data-testid="admin-crash-card">
      <CardHeader className="flex flex-row items-center justify-between space-y-0">
        <CardTitle className="text-base flex items-center gap-2"><Bug size={16} /> Blocchi segnalati dai telefoni ({items.length})</CardTitle>
        {items.length > 0 && (
          <Button variant="ghost" size="sm" onClick={clear} data-testid="admin-crash-clear-btn"><Trash2 size={14} className="mr-1" /> Svuota</Button>
        )}
      </CardHeader>
      <CardContent className="space-y-2" data-testid="admin-crash-list">
        {items.length === 0 && <p className="text-sm text-stone-500">Nessun blocco segnalato.</p>}
        {items.map((r, i) => <CrashRow key={`${r.created_at}-${i}`} r={r} i={i} />)}
      </CardContent>
    </Card>
  );
};

export const AppVersionCard = ({ auth }) => {
  const [v, setV] = useState(null);

  useEffect(() => { axios.get(`${API}/app-version`).then(({ data }) => setV(data)).catch(() => {}); }, []);

  const save = async (e) => {
    e.preventDefault();
    try {
      await axios.put(`${API}/admin/app-version`, v, auth);
      toast.success("Versioni salvate");
    } catch {
      toast.error("Controlla i numeri di versione (es. 1.8.1)");
    }
  };

  if (!v) return null;
  const field = (k, label, ph) => (
    <div className="space-y-1">
      <Label htmlFor={k}>{label}</Label>
      <Input id={k} value={v[k]} placeholder={ph} onChange={(e) => setV({ ...v, [k]: e.target.value.trim() })} data-testid={`admin-version-${k}`} />
    </div>
  );

  return (
    <Card data-testid="admin-version-card">
      <CardHeader><CardTitle className="text-base flex items-center gap-2"><Smartphone size={16} /> Avviso aggiornamento</CardTitle></CardHeader>
      <CardContent>
        <p className="text-sm text-stone-500 mb-3">Chi ha una versione più vecchia di quella indicata vede l'avviso con il tasto "Aggiorna". Lascia vuoto per non mostrarlo. Chi è sotto la versione minima obbligatoria vede una schermata che blocca l'app finché non aggiorna.</p>
        <form onSubmit={save} className="grid sm:grid-cols-2 gap-3">
          {field("android_version", "Ultima versione Android", "es. 1.8.1")}
          {field("android_url", "Link Google Play", "https://play.google.com/…")}
          {field("ios_version", "Ultima versione iPhone", "es. 1.8.0")}
          {field("ios_url", "Link App Store", "https://apps.apple.com/…")}
          {field("android_min_version", "Versione minima obbligatoria Android", "vuoto = nessun blocco")}
          {field("ios_min_version", "Versione minima obbligatoria iPhone", "vuoto = nessun blocco")}
          <Button type="submit" className="sm:col-span-2" data-testid="admin-version-save-btn">Salva</Button>
        </form>
      </CardContent>
    </Card>
  );
};

export const LegacyGroupCard = ({ auth }) => {
  const [info, setInfo] = useState(null);
  const [code, setCode] = useState("");
  useEffect(() => {
    axios.get(`${API}/admin/legacy-group`, auth).then(({ data }) => setInfo(data)).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (!info?.exists) return null;
  const reveal = async () => {
    if (!window.confirm("Viene creato un nuovo codice per il gruppo di test: l'eventuale codice precedente smette di funzionare. Continuare?")) return;
    try {
      setCode((await axios.post(`${API}/admin/legacy-group/code`, {}, auth)).data.code);
    } catch {
      toast.error("Operazione non riuscita");
    }
  };
  return (
    <Card data-testid="legacy-group-card">
      <CardHeader><CardTitle className="text-base">Dati precedenti ai gruppi di cura</CardTitle></CardHeader>
      <CardContent className="space-y-3 text-sm">
        <p className="text-stone-600">
          Gli assistiti creati prima dei gruppi ({info.patients}) sono conservati in un gruppo di test. Per vederli, crea un codice e inseriscilo nell'app in Impostazioni → Gruppo di cura.
        </p>
        {code && <code className="block rounded-lg bg-stone-100 px-3 py-2 text-base tracking-wider font-semibold" data-testid="legacy-group-code">{code}</code>}
        <Button variant="outline" onClick={reveal} data-testid="legacy-group-code-btn">Crea codice del gruppo di test</Button>
      </CardContent>
    </Card>
  );
};

const MIGRATION_STATUS = { migrated: "Spostato", refused_already_used: "Rifiutato: già usato", refused_target_has_premium: "Rifiutato: telefono già Premium" };

export const IdMigrationsCard = ({ auth }) => {
  const [items, setItems] = useState([]);
  useEffect(() => {
    axios.get(`${API}/admin/id-migrations`, auth).then(({ data }) => setItems(data)).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (items.length === 0) return null;
  return (
    <Card data-testid="admin-migrations-card">
      <CardHeader><CardTitle className="text-base">Cambi di identificativo ({items.length})</CardTitle></CardHeader>
      <CardContent className="space-y-2 text-sm" data-testid="admin-migrations-list">
        {items.map((m, i) => (
          <div key={`${m.created_at}-${i}`} className="rounded-lg border border-stone-200 p-3 flex flex-wrap items-center gap-2" data-testid={`admin-migration-row-${i}`}>
            <span className="font-medium text-stone-800">{new Date(m.created_at).toLocaleString("it-IT")}</span>
            <Badge variant={m.status === "migrated" ? "outline" : "destructive"}>{MIGRATION_STATUS[m.status] || m.status}</Badge>
            <span className="text-stone-500 break-all">{m.from_id} → {m.to_id}</span>
          </div>
        ))}
      </CardContent>
    </Card>
  );
};
