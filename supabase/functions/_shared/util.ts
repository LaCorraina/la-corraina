// Utilidades comunes de las funciones de La Corraina
import { createClient, SupabaseClient } from "npm:@supabase/supabase-js@2.45.4";
import { SMTPClient } from "https://deno.land/x/denomailer@1.6.0/mod.ts";

// Datos de Gmail (se aceptan también los nombres SMPT_ por si se escribieron así)
export const smtpUser = () => Deno.env.get("SMTP_USER") || Deno.env.get("SMPT_USER") || "";
export const smtpPass = () => (Deno.env.get("SMTP_PASS") || Deno.env.get("SMPT_PASS") || "").replace(/\s+/g, "");
export const APP_URL = Deno.env.get("APP_URL") ?? "https://lacorraina.github.io/la-corraina/";
const SB_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const ANON = Deno.env.get("SUPABASE_ANON_KEY")!;

export const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
export const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });
export const fail = (msg: string, status = 400) => json({ error: msg }, status);

export const admin = (): SupabaseClient => createClient(SB_URL, SERVICE, { auth: { persistSession: false } });
export const anon = (): SupabaseClient => createClient(SB_URL, ANON, { auth: { persistSession: false } });

// Usuario que llama (o null) y si es administrador
export async function caller(req: Request) {
  const tok = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!tok || tok === ANON) return null;
  const sb = admin();
  const { data } = await sb.auth.getUser(tok);
  if (!data?.user) return null;
  const { data: p } = await sb.from("profiles").select("*").eq("id", data.user.id).single();
  if (!p || p.blocked) return null;
  return p as { id: string; role: string; email: string; name: string };
}
export async function requireAdmin(req: Request) {
  const c = await caller(req);
  if (!c || c.role !== "admin") throw new Error("Solo un administrador puede hacer esto");
  return c;
}

export async function settings() {
  const { data } = await admin().from("settings").select("*").eq("id", 1).single();
  return data as Record<string, any>;
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

// Envío de correo por Gmail (SMTP 465). Si no está configurado, solo se registra el fallo.
export async function sendMail(to: string, subject: string, text: string) {
  const user = smtpUser(), pass = smtpPass();
  const sb = admin();
  if (!user || !pass) {
    await sb.from("mail_log").insert({ to_email: to, subject, ok: false, error: "Correo sin configurar (SMTP_USER/SMTP_PASS)" });
    return false;
  }
  const html = `<div style="font-family:Arial,sans-serif;font-size:15px;color:#3d3d3a;max-width:560px">
    <div style="background:#c9c58a;padding:14px 18px;border-radius:10px 10px 0 0;font:bold 20px Arial;letter-spacing:1px">LA CORRAINA</div>
    <div style="border:2px solid #c9c58a;border-top:0;padding:18px;border-radius:0 0 10px 10px;white-space:pre-line">${esc(text)}</div>
    <p style="font-size:12px;color:#6b6a55">Embutidos alleranos · <a href="${APP_URL}">${APP_URL}</a></p></div>`;
  try {
    const client = new SMTPClient({ connection: { hostname: "smtp.gmail.com", port: 465, tls: true, auth: { username: user, password: pass } } });
    await client.send({ from: `La Corraina <${user}>`, to, subject, content: text, html });
    await client.close();
    await sb.from("mail_log").insert({ to_email: to, subject, ok: true });
    return true;
  } catch (e) {
    await sb.from("mail_log").insert({ to_email: to, subject, ok: false, error: String(e).slice(0, 300) });
    return false;
  }
}

export const eur = (n: number) => Number(n).toLocaleString("es-ES", { style: "currency", currency: "EUR" });
export const fLong = (d: string | Date) =>
  new Date(d).toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/Madrid" });

export function handler(fn: (req: Request) => Promise<Response>) {
  return async (req: Request) => {
    if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
    try { return await fn(req); } catch (e) { return fail(e instanceof Error ? e.message : String(e)); }
  };
}

// Correos que reciben los avisos internos (varios, separados por comas, punto y coma o saltos de línea)
export function adminMails(s: { admin_email?: string } | null): string[] {
  const list = String(s?.admin_email ?? "").split(/[\s,;]+/).map((x) => x.trim().toLowerCase())
    .filter((x) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x));
  const uniq = [...new Set(list)];
  if (!uniq.length && smtpUser()) uniq.push(smtpUser());
  return uniq;
}
export async function notifyAdmins(s: { admin_email?: string } | null, subject: string, text: string) {
  for (const to of adminMails(s)) await sendMail(to, subject, text);
}
