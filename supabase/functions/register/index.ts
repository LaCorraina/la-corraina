// Registro de cliente: crea la cuenta y Supabase le envía por correo el enlace para poner su contraseña
import { admin, APP_URL, fail, handler, json } from "../_shared/util.ts";

Deno.serve(handler(async (req) => {
  const b = await req.json();
  const email = String(b.email ?? "").trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return fail("Correo no válido");
  if (!String(b.name ?? "").trim()) return fail("Falta el nombre");
  const data = { name: b.name, phone: b.phone ?? "", address: b.address ?? "", cp: b.cp ?? "", city: b.city ?? "", province: b.province ?? "" };
  const { error } = await admin().auth.admin.inviteUserByEmail(email, { data, redirectTo: APP_URL });
  if (error) {
    if (/already|registered|exists/i.test(error.message)) return fail("Ese correo ya tiene cuenta. Inicia sesión o recupera la contraseña.");
    return fail("No se pudo crear la cuenta: " + error.message);
  }
  return json({ ok: true });
}));
