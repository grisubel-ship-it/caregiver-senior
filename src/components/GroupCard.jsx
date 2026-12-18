import { useEffect, useState } from "react";
import axios from "axios";
import { toast } from "sonner";
import { Users, Copy, RefreshCw, LogIn } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ensureGroup, joinGroup, rotateGroupCode } from "@/lib/group";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;
const errText = (e, fallback) => (typeof e?.response?.data?.detail === "string" ? e.response.data.detail : fallback);

export const GroupCard = () => {
  const [code, setCode] = useState("");
  const [patients, setPatients] = useState(null);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);

  const load = async () => {
    try {
      setCode(await ensureGroup());
      setPatients((await axios.get(`${API}/groups/me`)).data.patients);
    } catch {
      setPatients(null);
    }
  };
  useEffect(() => { load(); }, []);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      toast.success("Codice copiato");
    } catch {
      toast.info(`Codice: ${code}`);
    }
  };

  const run = async (fn) => {
    setBusy(true);
    try {
      await fn();
    } finally {
      setBusy(false);
    }
  };

  const join = () => run(async () => {
    if (!window.confirm("Entrando in un altro gruppo questo telefono non vedrà più gli assistiti attuali, a meno che tu non abbia conservato il codice qui sopra. Continuare?")) return;
    try {
      const data = await joinGroup(input);
      toast.success(`Sei entrato nel gruppo (${data.patients} assistiti)`);
      window.location.assign("/");
    } catch (e) {
      toast.error(errText(e, "Codice non valido"));
    }
  });

  const rotate = () => run(async () => {
    if (!window.confirm("Il codice attuale smetterà di funzionare su tutti gli altri telefoni: dovrai comunicare loro quello nuovo. Continuare?")) return;
    try {
      setCode(await rotateGroupCode());
      toast.success("Nuovo codice creato");
    } catch (e) {
      toast.error(errText(e, "Operazione non riuscita"));
    }
  });

  return (
    <Card data-testid="group-card">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base"><Users size={18} /> Gruppo di cura</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        <p className="text-stone-600">
          Gli assistiti sono visibili solo a chi ha questo codice. Comunicalo a familiari, badanti e OSS che devono collaborare e conservalo:
          serve anche per ritrovare i dati se reinstalli l'app o cambi telefono.
        </p>
        <div className="flex items-center gap-2">
          <code className="flex-1 rounded-lg bg-stone-100 px-3 py-2 text-base tracking-wider font-semibold text-stone-900 break-all" data-testid="group-code">{code || "…"}</code>
          <Button variant="outline" size="icon" onClick={copy} disabled={!code} aria-label="Copia codice" data-testid="group-code-copy-btn"><Copy size={16} /></Button>
        </div>
        {patients !== null && <p className="text-xs text-stone-500" data-testid="group-patients-count">Assistiti nel gruppo: {patients}</p>}
        <div className="flex gap-2 pt-1">
          <Input value={input} onChange={(e) => setInput(e.target.value.toUpperCase())} placeholder="Codice di un altro gruppo" className="uppercase tracking-wider" data-testid="group-join-input" />
          <Button variant="outline" onClick={join} disabled={busy || input.trim().length < 16} className="shrink-0 border-teal-600 text-teal-700" data-testid="group-join-btn">
            <LogIn size={14} className="mr-1" /> Entra
          </Button>
        </div>
        <Button variant="ghost" size="sm" onClick={rotate} disabled={busy || !code} className="text-stone-600 px-0" data-testid="group-rotate-btn">
          <RefreshCw size={14} className="mr-1" /> Genera un nuovo codice (blocca chi ha quello vecchio)
        </Button>
      </CardContent>
    </Card>
  );
};
