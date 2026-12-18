// src/lib/subscription.js
// Wrapper per RevenueCat Purchases con fallback sicuro su web (dove il plugin non funziona).
// Persiste un appUserID stabile via localStorage.

import axios from "axios";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;
const APP_USER_ID_KEY = "cgsync.app_user_id";
const RC_KEYS = {
  android: process.env.REACT_APP_RC_ANDROID_KEY || "",
  ios: process.env.REACT_APP_RC_IOS_KEY || "",
};
const rcKey = () => RC_KEYS[window.Capacitor?.getPlatform?.()] || "";

// Rileva se siamo nell'app nativa Capacitor
export function isNative() {
  return typeof window !== "undefined"
    && window.Capacitor
    && typeof window.Capacitor.isNativePlatform === "function"
    && window.Capacitor.isNativePlatform();
}

// Ottiene o crea un ID stabile per l'utente/dispositivo
export function getAppUserId() {
  if (typeof localStorage === "undefined") return "anon";
  let id = localStorage.getItem(APP_USER_ID_KEY);
  if (!id) {
    id = `u_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem(APP_USER_ID_KEY, id);
  }
  return id;
}

// Configura RevenueCat SDK (solo su native, una sola volta)
let _rcConfigured = false;
let _rcConfiguring = null;
export let rcProblem = "";
const RC_PREFIX = { android: "goog_", ios: "appl_" };

// Registra il motivo per cui gli abbonamenti non sono disponibili
function reportRc(msg) {
  rcProblem = msg;
  console.error("[RevenueCat]", msg);
  axios.post(`${API}/crash-reports`, {
    source: "rc", app_version: "", device: navigator.userAgent.slice(0, 200), report: msg.slice(0, 5000),
  }).catch(() => {});
}

async function doConfigure() {
  const platform = window.Capacitor?.getPlatform?.();
  const key = rcKey();
  if (!key) return reportRc(`Chiave RevenueCat mancante per ${platform}`);
  if (!key.startsWith(RC_PREFIX[platform])) {
    return reportRc(`Chiave RevenueCat errata per ${platform}: deve iniziare con ${RC_PREFIX[platform]}`);
  }
  try {
    const { Purchases, LOG_LEVEL } = await import("@revenuecat/purchases-capacitor");
    await Purchases.setLogLevel({ level: LOG_LEVEL.INFO });
    await Purchases.configure({ apiKey: key, appUserID: getAppUserId() });
    _rcConfigured = true;
    rcProblem = "";
    console.log("[RevenueCat] configurato per", platform);
  } catch (e) {
    reportRc(`Avvio RevenueCat non riuscito: ${e?.message || e}`);
  }
}

export async function configureRevenueCat() {
  if (!isNative() || _rcConfigured) return;
  if (!_rcConfiguring) _rcConfiguring = doConfigure().finally(() => { _rcConfiguring = null; });
  return _rcConfiguring;
}

// Recupera le offerte da RevenueCat
export async function getOfferings() {
  if (!isNative()) return null;
  if (!_rcConfigured) return null;
  try {
    const { Purchases } = await import("@revenuecat/purchases-capacitor");
    const result = await Purchases.getOfferings();
    console.log("[RevenueCat] offerta corrente:", result.current?.identifier, "offerte:", Object.keys(result.all || {}));
    // Cerca i piani in tutte le offerte, partendo da quella corrente
    const all = [result.current, ...Object.values(result.all || {})].filter(Boolean);
    const offering = { availablePackages: all.flatMap((o) => o.availablePackages || []) };
    const ids = offering.availablePackages.map((p) => `${p.identifier}=${p.product?.identifier}`).join(", ");
    const picked = pickPackages(offering);
    if (!picked.monthly || !picked.yearly) {
      reportRc(`Piani non trovati. Offerta corrente: ${result.current?.identifier || "nessuna"}. Pacchetti: ${ids || "nessuno"}`);
    }
    return offering;
  } catch (e) {
    reportRc(`Lettura offerte non riuscita: ${e?.code || ""} ${e?.message || e} ${e?.underlyingErrorMessage || ""}`);
    return null;
  }
}

// Acquisto pacchetto
export async function purchasePackage(pkg) {
  if (!isNative() || !_rcConfigured) {
    throw new Error(rcProblem || "Lo store non è disponibile in questo momento.");
  }
  const { Purchases } = await import("@revenuecat/purchases-capacitor");
  try {
    console.log("[RevenueCat] acquisto avviato:", pkg?.product?.identifier);
    const result = await Purchases.purchasePackage({ aPackage: pkg });
    console.log("[RevenueCat] acquisto completato:", Object.keys(result.customerInfo?.entitlements?.active || {}));
    return result.customerInfo;
  } catch (e) {
    if (!e?.userCancelled) {
      reportRc(`Acquisto non riuscito (${pkg?.product?.identifier || "?"}): ${e?.code || ""} ${e?.message || e} ${e?.underlyingErrorMessage || ""}`);
    }
    throw e;
  }
}

// Controlla sullo store se l'abbonamento è attivo (senza aspettare il server)
export async function syncStorePro() {
  if (!isNative()) return false;
  try {
    await configureRevenueCat();
    if (!_rcConfigured) return false;
    const { Purchases } = await import("@revenuecat/purchases-capacitor");
    const { customerInfo } = await Purchases.getCustomerInfo();
    return rememberStorePro(customerInfo);
  } catch {
    return false;
  }
}

// Ripristina acquisti
export async function restorePurchases() {
  if (!isNative() || !_rcConfigured) return null;
  const { Purchases } = await import("@revenuecat/purchases-capacitor");
  const result = await Purchases.restorePurchases();
  return result.customerInfo;
}

// Entitlement server-side (fonte di verità)
export async function fetchEntitlement() {
  const uid = getAppUserId();
  const { data } = await axios.get(`${API}/subscription/entitlement`, { params: { app_user_id: uid } });
  return data;
}

// Uso corrente handover (per mostrare "N/3 rimasti")
export async function fetchUsage() {
  const uid = getAppUserId();
  const { data } = await axios.get(`${API}/subscription/usage`, { params: { app_user_id: uid } });
  return data;
}

export const isIOS = () => isNative() && window.Capacitor.getPlatform?.() === "ios";

// Stato di accesso (prova 30gg / convenzione / abbonamento). Su iPhone solo abbonamento Apple
export async function fetchAccess() {
  const params = { app_user_id: getAppUserId(), ...(isIOS() ? { platform: "ios" } : {}) };
  const { data } = await axios.get(`${API}/access/status`, { params });
  return data;
}

export async function redeemConvention(code) {
  const { data } = await axios.post(`${API}/conventions/redeem`, { code, app_user_id: getAppUserId() });
  return data;
}

// Abbonamento attivo lato store (subito dopo l'acquisto, prima del webhook)
const RC_PRO_UNTIL_KEY = "cgsync.rc_pro_until";
export function rememberStorePro(customerInfo) {
  const active = customerInfo?.entitlements?.active || {};
  const ent = active.pro_access || Object.values(active)[0];
  if (!ent) {
    localStorage.removeItem(RC_PRO_UNTIL_KEY);
    return false;
  }
  const until = ent.expirationDate ? new Date(ent.expirationDate).getTime() : Date.now() + 864e5;
  localStorage.setItem(RC_PRO_UNTIL_KEY, String(until));
  return true;
}
export function hasLocalStorePro() {
  return Number(localStorage.getItem(RC_PRO_UNTIL_KEY) || 0) > Date.now();
}

// Product ID App Store Connect (iPhone)
export const IOS_PRODUCTS = {
  monthly: "it.belfo64caregiversenior.monthly2",
  yearly: "it.belfo64caregiversenior.yearly2",
};

// Trova i pacchetti mensile/annuale dalle offerte RevenueCat
export function pickPackages(offering) {
  const pkgs = offering?.availablePackages || [];
  const ios = window.Capacitor?.getPlatform?.() === "ios";
  const byId = (id) => pkgs.find((p) => p.product?.identifier === id);
  const find = (type, id) =>
    pkgs.find((p) => p.packageType === type) ||
    pkgs.find((p) => (p.product?.identifier || "").startsWith(id));
  if (ios) return { monthly: byId(IOS_PRODUCTS.monthly), yearly: byId(IOS_PRODUCTS.yearly) };
  const byWord = (re) => pkgs.find((p) => re.test(p.product?.identifier || ""));
  return {
    monthly: find("MONTHLY", "pro:monthly") || byWord(/month/i),
    yearly: find("ANNUAL", "pro:annual") || byWord(/annual|year/i),
  };
}

// ID legato al telefono (sopravvive alla reinstallazione dell'app)
let _idReady = null;
export function initAppUserId() {
  if (!_idReady) {
    _idReady = (async () => {
      if (!isNative()) return getAppUserId();
      try {
        const { Device } = await import("@capacitor/device");
        const { identifier } = await Device.getId();
        if (!identifier) return getAppUserId();
        const deviceId = `d_${identifier}`;
        const current = localStorage.getItem(APP_USER_ID_KEY);
        if (current && current !== deviceId) {
          await axios.post(`${API}/access/migrate`, { from_id: current, to_id: deviceId });
        }
        localStorage.setItem(APP_USER_ID_KEY, deviceId);
      } catch (e) {
        console.warn("[subscription] Device ID non disponibile", e);
      }
      return getAppUserId();
    })();
  }
  return _idReady;
}

// Codice convenzione dal link Google Play (solo al primo avvio dopo l'installazione)
const REFERRER_DONE_KEY = "cgsync.referrer_checked";
export async function consumeInstallReferrerCode() {
  if (!isNative() || localStorage.getItem(REFERRER_DONE_KEY)) return null;
  localStorage.setItem(REFERRER_DONE_KEY, "1");
  try {
    const { registerPlugin } = await import("@capacitor/core");
    const { referrer } = await registerPlugin("InstallReferrer").getReferrer();
    return parseCodeFromText(decodeURIComponent(referrer || ""));
  } catch {
    return null;
  }
}

export function parseCodeFromText(text) {
  const m = /(?:conv_code=|[?&]code=|\/c\/)([A-Za-z0-9-]{3,40})/.exec(text || "");
  return m ? m[1].toUpperCase() : null;
}

export const PLAY_URL = "https://play.google.com/store/apps/details?id=com.caregiversync.app";
export const playUrlWithCode = (code) => `${PLAY_URL}&referrer=${encodeURIComponent(`conv_code=${code}`)}`;

// Da compilare quando l'app sarà pubblicata su App Store (es. https://apps.apple.com/it/app/caregiver-senior/id123)
export const APP_STORE_URL = "";
export const isIOSDevice = () => /iphone|ipad|ipod/i.test(navigator.userAgent);
export const isAndroidDevice = () => /android/i.test(navigator.userAgent);
