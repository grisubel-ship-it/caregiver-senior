import { useState } from "react";
import { useLocation } from "react-router-dom";
import { toast } from "sonner";
import { Capacitor } from "@capacitor/core";
import { Users, LogIn, Smartphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { getGroupCode, isGroupCode, joinGroup } from "@/lib/group";
import { PLAY_URL } from "@/lib/subscription";
import { StoreButtons } from "@/pages/DownloadPage";

const appLink = (code) =>
  /android/i.test(navigator.userAgent)
    ? `intent://g?k=${code}#Intent;scheme=caregiversync;package=com.caregiversync.app;S.browser_fallback_url=${encodeURIComponent(PLAY_URL)};end`
    : `caregiversync://g?k=${code}`;

export default function GroupInvitePage() {
  const { hash } = useLocation();
  const code = decodeURIComponent(hash.replace(/^#/, "")).toUpperCase();
  const [busy, setBusy] = useState(false);
  const native = Capacitor.isNativePlatform();
  const current = getGroupCode();

  if (!isGroupCode(code)) {
    return (
      <Card className="max-w-md mx-auto border-red-200 bg-red-50" data-testid="group-invite-invalid">
        <CardContent className="p-6 text-center text-red-900">
          <div className="font-semibold text-lg">Invito non valido</div>
          <p className="text-sm mt-1">Il link è incompleto. Chiedi a chi ti ha invitato di mandartelo di nuovo.</p>
        </CardContent>
      </Card>
    );
  }

  const join = async () => {
    if (current && current !== code && !window.confirm("Entrando in questo gruppo, questo dispositivo non vedrà più gli assistiti del gruppo attuale. Continuare?")) return;
    setBusy(true);
    try {
      const data = await joinGroup(code);
      toast.success(`Sei entrato nel gruppo (${data.patients} assistiti)`);
      window.location.assign("/");
    } catch (e) {
      toast.error(typeof e?.response?.data?.detail === "string" ? e.response.data.detail : "Invito non più valido: chiedi un nuovo link.");
      setBusy(false);
    }
  };

  const joinBtn = (variant) => (
    <Button variant={variant} size="lg" className="w-full" onClick={join} disabled={busy} data-testid="group-invite-join-btn">
      <LogIn size={18} className="mr-2" /> {native ? "Entra nel gruppo" : "Entra da questo browser"}
    </Button>
  );

  return (
    <div className="max-w-md mx-auto space-y-5" data-testid="group-invite-page">
      <div className="text-center space-y-2">
        <div className="w-14 h-14 rounded-2xl bg-teal-600 mx-auto grid place-items-center"><Users size={26} className="text-white" /></div>
        <h1 className="text-2xl font-semibold text-stone-900">Sei stato invitato in un gruppo di cura</h1>
        <p className="text-sm text-stone-600">Entrando vedrai gli stessi assistiti, il diario e i documenti di chi ti ha invitato.</p>
      </div>
      <Card>
        <CardContent className="p-5 space-y-3">
          <code className="block text-center rounded-lg bg-stone-100 px-3 py-2 text-base tracking-wider font-semibold" data-testid="group-invite-code">{code}</code>
          {current === code ? (
            <p className="text-sm text-center text-teal-800" data-testid="group-invite-already">Questo dispositivo è già in questo gruppo.</p>
          ) : native ? (
            joinBtn("default")
          ) : (
            <>
              <Button asChild size="lg" className="w-full" data-testid="group-invite-open-app-btn">
                <a href={appLink(code)}><Smartphone size={18} className="mr-2" /> Apri nell'app</a>
              </Button>
              {joinBtn("outline")}
            </>
          )}
        </CardContent>
      </Card>
      {!native && (
        <div className="space-y-2 text-center">
          <p className="text-sm text-stone-600">Non hai ancora l'app? Installala, poi tocca di nuovo il link dell'invito.</p>
          <StoreButtons />
        </div>
      )}
    </div>
  );
}
