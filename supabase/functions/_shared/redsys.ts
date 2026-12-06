// Firma HMAC-SHA256 de Redsys (clave derivada con 3DES por número de pedido)
import CryptoJS from "npm:crypto-js@4.2.0";

export const REDSYS_URL = (Deno.env.get("REDSYS_ENV") ?? "test") === "live"
  ? "https://sis.redsys.es/sis/realizarPago"
  : "https://sis-t.redsys.es:25443/sis/realizarPago";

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
