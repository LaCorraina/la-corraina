// Mensajes cliente <-> La Corraina, con copia por correo a ambas partes
import { admin, caller, fail, handler, json, sendMail, settings } from "../_shared/util.ts";

Deno.serve(handler(async (req) => {
  const b = await req.json();
  const body = String(b.body ?? "").trim().slice(0, 4000);
  if (!body) return fail("El mensaje está vacío");
  const me = await caller(req);
  const sb = admin();
  const s = await settings();
  const adminMail = s.admin_email || Deno.env.get("SMTP_USER") || "";

  if (b.action === "reply") {
    if (!me || me.role !== "admin") return fail("Solo un administrador puede responder", 403);
    const thread = String(b.thread ?? "").toLowerCase();
    const { data: first } = await sb.from("messages").select("name").eq("thread", thread).limit(1).single();
    if (!first) return fail("Conversación no encontrada");
    await sb.from("messages").insert({ thread, name: first.name, sender: "admin", body, user_id: me.id });
    await sendMail(thread, "Respuesta de La Corraina", `Hola ${first.name}:\n\n${body}\n\nPuedes contestar desde el apartado Mensajes de la app.`);
    if (adminMail) await sendMail(adminMail, `Copia de tu respuesta a ${first.name}`, body);
    return json({ ok: true });
  }

  // Mensaje de un cliente (registrado o invitado)
  let thread: string, name: string, token: string | null = null;
  if (me) { thread = me.email; name = me.name || me.email; }
  else {
    thread = String(b.email ?? "").trim().toLowerCase();
    name = String(b.name ?? "").trim();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(thread) || !name) return fail("Indica tu nombre y un correo válido");
    token = b.guest_token || crypto.randomUUID();
  }
  const { error } = await sb.from("messages").insert({ thread, name, sender: "cliente", body, user_id: me?.id ?? null, guest_token: token });
  if (error) return fail(error.message);
  await sendMail(thread, "Copia de tu mensaje a La Corraina", `Hola ${name}:\n\nHemos recibido tu mensaje y te responderemos pronto.\n\n«${body}»`);
  if (adminMail) await sendMail(adminMail, `Nuevo mensaje de ${name}`, `${name} (${thread}) escribe:\n\n${body}`);
  return json({ ok: true, guest_token: token });
}));
