// Firma HMAC-SHA256 de Redsys (clave derivada con 3DES por número de pedido)
import CryptoJS from "npm:crypto-js@4.2.0";

function orderKey(order: string, secretB64: string) {
  const key = CryptoJS.enc.Base64.parse(secretB64);
  const iv = CryptoJS.lib.WordArray.create([0, 0], 8);
  return CryptoJS.TripleDES.encrypt(CryptoJS.enc.Utf8.parse(order), key, {
    iv, mode: CryptoJS.mode.CBC, padding: CryptoJS.pad.ZeroPadding,
  }).ciphertext;
}

export function sign(paramsB64: string, order: string, secretB64: string) {
  return CryptoJS.HmacSHA256(paramsB64, orderKey(order, secretB64)).toString(CryptoJS.enc.Base64);
}

export const toB64 = (o: unknown) => btoa(JSON.stringify(o));
export const fromB64 = (s: string) => JSON.parse(atob(s.replace(/-/g, "+").replace(/_/g, "/")));
export const urlSafe = (s: string) => s.replace(/\+/g, "-").replace(/\//g, "_");

// ---------- Configuración ----------
// Secretos (Supabase → Edge Functions → Secrets):
//   REDSYS_FUC            nº de comercio (9 cifras)
//   REDSYS_TERMINAL       nº de terminal (por defecto 1)
//   REDSYS_KEY            clave SHA-256 del entorno REAL
//   REDSYS_KEY_TEST       clave SHA-256 del entorno de PRUEBAS (si no se pone, se usa REDSYS_KEY)
//   REDSYS_BIZUM_TERMINAL terminal propio para Bizum, solo si el banco lo da aparte
//   REDSYS_BIZUM_KEY      clave de ese terminal, solo si es distinta
// El modo (pruebas o real) se elige en el panel: Pagos y envío.
const env = (k: string) => (Deno.env.get(k) ?? "").trim();
export const redsysUrl = (mode: string) => mode === "real"
  ? "https://sis.redsys.es/sis/realizarPago"
  : "https://sis-t.redsys.es:25443/sis/realizarPago";
export function redsysCfg(mode: string, method: string) {
  const live = mode === "real", bz = method === "Bizum";
  const base = live ? env("REDSYS_KEY") : (env("REDSYS_KEY_TEST") || env("REDSYS_KEY"));
  return {
    fuc: env("REDSYS_FUC"),
    term: (bz && env("REDSYS_BIZUM_TERMINAL")) || env("REDSYS_TERMINAL") || "1",
    key: (bz && env("REDSYS_BIZUM_KEY")) || base,
    url: redsysUrl(mode),
  };
}
// Todas las claves configuradas, para comprobar la firma de los avisos de Redsys
export const redsysKeys = () => [...new Set(["REDSYS_KEY", "REDSYS_KEY_TEST", "REDSYS_BIZUM_KEY"].map(env).filter(Boolean))];
export function redsysStatus() {
  const fuc = env("REDSYS_FUC");
  return {
    fuc: !!fuc, fucEnd: fuc ? fuc.slice(-3) : "", fucOk: /^\d{9}$/.test(fuc),
    terminal: env("REDSYS_TERMINAL") || "1",
    key: !!env("REDSYS_KEY"), keyTest: !!env("REDSYS_KEY_TEST"),
    bizumTerminal: env("REDSYS_BIZUM_TERMINAL"), bizumKey: !!env("REDSYS_BIZUM_KEY"),
  };
}
