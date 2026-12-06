// Gestión de usuarios para administradores: listar, invitar, editar, bloquear, eliminar, reenviar contraseña
import { admin, anon, APP_URL, fail, handler, json, requireAdmin } from "../_shared/util.ts";

const FIELDS = ["name", "phone", "address", "cp", "city", "province"];

Deno.serve(handler(async (req) => {
  const me = await requireAdmin(req);
  const b = await req.json();
  const sb = admin();
  const activeAdmins = async (except?: string) => {
    const { data } = await sb.from("profiles").select("id").eq("role", "admin").eq("blocked", false);
    return (data ?? []).filter((x) => x.id !== except).length;
  };

  switch (b.action) {
    case "list": {
      const { data: profs } = await sb.from("profiles").select("*").order("name");
      const { data: au } = await sb.auth.admin.listUsers({ perPage: 1000 });
      const m = new Map((au?.users ?? []).map((u) => [u.id, u]));
      return json((profs ?? []).map((p) => {
        const u = m.get(p.id);
        return { ...p, last_sign_in: u?.last_sign_in_at ?? null, pending: !u?.last_sign_in_at };
      }));
    }
    case "invite": {
      const email = String(b.email ?? "").trim().toLowerCase();
      const role = ["admin", "distribuidor"].includes(b.role) ? b.role : "cliente";
      const data: Record<string, string> = {};
      for (const f of FIELDS) data[f] = String(b[f] ?? "");
      const { data: r, error } = await sb.auth.admin.inviteUserByEmail(email, { data, redirectTo: APP_URL });
      if (error) return fail(/already|registered|exists/i.test(error.message) ? "Ya existe un usuario con ese correo" : error.message);
      await sb.from("profiles").update({ role, ...data }).eq("id", r.user.id);
      return json({ ok: true, id: r.user.id });
    }
    case "update": {
      const upd: Record<string, string> = {};
      for (const f of FIELDS) if (f in b) upd[f] = String(b[f] ?? "");
      if (["admin", "cliente", "distribuidor"].includes(b.role)) {
        if (b.id === me.id && b.role !== "admin") return fail("No puedes quitarte el perfil de administrador");
        if (b.role !== "admin" && (await activeAdmins(b.id)) < 1) return fail("Debe quedar al menos un administrador activo");
        upd.role = b.role;
      }
      if (b.email) {
        const email = String(b.email).trim().toLowerCase();
        const { error } = await sb.auth.admin.updateUserById(b.id, { email, email_confirm: true });
        if (error) return fail(error.message);
        upd.email = email;
      }
      const { error } = await sb.from("profiles").update(upd).eq("id", b.id);
      if (error) return fail(error.message);
      return json({ ok: true });
    }
    case "block": {
      if (b.id === me.id) return fail("No puedes bloquearte a ti mismo");
      if (b.blocked && (await activeAdmins(b.id)) < 1) return fail("Debe quedar al menos un administrador activo");
      await sb.auth.admin.updateUserById(b.id, { ban_duration: b.blocked ? "876000h" : "none" });
      await sb.from("profiles").update({ blocked: !!b.blocked }).eq("id", b.id);
      return json({ ok: true });
    }
    case "delete": {
      if (b.id === me.id) return fail("No puedes eliminarte a ti mismo");
      if ((await activeAdmins(b.id)) < 1) return fail("Debe quedar al menos un administrador activo");
      const { error } = await sb.auth.admin.deleteUser(b.id);
      if (error) return fail(error.message);
      return json({ ok: true });
    }
    case "reset": {
      const { data: p } = await sb.from("profiles").select("email").eq("id", b.id).single();
      if (!p) return fail("Usuario no encontrado");
      const { error } = await anon().auth.resetPasswordForEmail(p.email, { redirectTo: APP_URL });
      if (error) return fail(error.message);
      return json({ ok: true });
    }
  }
  return fail("Acción desconocida");
}));
