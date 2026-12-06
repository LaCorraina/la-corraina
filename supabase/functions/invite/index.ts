// Invitar a un amigo: envía un correo con el enlace a la entrada de La Corraina.
// El texto es fijo (solo cambia el nombre de quien invita) y hay límites para que no se use como spam.
import { admin, APP_URL, fail, handler, json, sendMail } from "../_shared/util.ts";

const SUBJ = " te invita a La Corraina";

Deno.serve(handler(async (req) => {
  const b = await req.json();
  const email = String(b.email ?? "").trim().toLowerCase();
  const name = String(b.name ?? "").replace(/[\r\n<>]/g, " ").trim().slice(0, 60);
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return fail("Correo no válido");
  if (!name) return fail("Escribe tu nombre");
  if (!Deno.env.get("SMTP_USER") || !Deno.env.get("SMTP_PASS")) return fail("Correo sin configurar");

  const sb = admin();
  const hour = new Date(Date.now() - 3600e3).toISOString(), day = new Date(Date.now() - 86400e3).toISOString();
  const { count: total } = await sb.from("mail_log").select("id", { count: "exact", head: true }).like("subject", "%" + SUBJ).gte("created_at", hour);
  if ((total ?? 0) >= 30) return fail("Se han enviado muchas invitaciones en la última hora. Prueba más tarde o comparte el QR.");
  const { count: same } = await sb.from("mail_log").select("id", { count: "exact", head: true }).like("subject", "%" + SUBJ).eq("to_email", email).gte("created_at", day);
  if ((same ?? 0) > 0) return fail("Ya se ha invitado a ese correo hoy.");

  const ok = await sendMail(email, name + SUBJ,
    `Hola:\n\n${name} te invita a conocer La Corraina, embutidos alleranos con la receta original de Cal Xabú: chorizo, morcilla, conservas, quesos y sidra de Aller.\n\nEntra aquí para registrarte, comprar como invitado o descargar la app en tu móvil u ordenador:\n${APP_URL}\n\nSi no conoces a ${name}, ignora este mensaje.\n\nLa Corraina`);
  if (!ok) return fail("No se pudo enviar el correo");
  return json({ ok: true });
}));
