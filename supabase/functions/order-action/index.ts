// Circuito de pedidos (solo administradores): preparar, enviar, incidencia, entregar, cancelar y editar.
// Cada paso queda en order_events y, si se marca, avisa al cliente por correo.
import { admin, APP_URL, fail, fLong, handler, json, requireAdmin, sendMail } from "../_shared/util.ts";

const ST: Record<string, string> = {
  pendiente_pago: "Pendiente de pago", pendiente_preparacion: "Pendiente de preparación", preparado: "Preparado",
  enviado: "Enviado", incidencia: "Enviado con incidencia", entregado: "Entregado", cancelado: "Cancelado",
};
const TRACK: Record<string, string> = {
  "SEUR": "https://www.seur.com/livetracking/?segOnlineIdentificador=",
  "Correos Express": "https://s.correosexpress.com/SeguimientoSinCP/search?n=",
  "Correos": "https://www.correos.es/es/es/herramientas/localizador/envios/detalle?tracking-number=",
  "MRW": "https://www.mrw.es/seguimiento_envios/MRW_resultados_consultas.asp?modo=nacional&envio=",
  "GLS": "https://mygls.gls-spain.es/e/",
};
const FROM: Record<string, string[]> = {
  preparar: ["pendiente_preparacion"],
  enviar: ["preparado", "pendiente_preparacion"],
  incidencia: ["enviado", "incidencia"],
  entregar: ["enviado", "incidencia", "preparado"],
  cancelar: ["pendiente_pago", "pendiente_preparacion", "preparado", "enviado", "incidencia"],
};
// Fecha «AAAA-MM-DD» → mediodía de ese día (hora peninsular aproximada)
const day = (s: string) => new Date(String(s).slice(0, 10) + "T12:00:00+01:00").toISOString();
const ddmm = (s: string) => new Date(s).toLocaleDateString("es-ES", { timeZone: "Europe/Madrid", day: "2-digit", month: "2-digit", year: "numeric" });
const sign = "\n\nGracias por confiar en nosotros.\nEmbutidos La Corraina";

function trackInfo(carrier: string, raw: string) {
  const t = String(raw ?? "").trim();
  if (!t) return { tracking: "", tracking_url: "" };
  if (/^https?:\/\//i.test(t)) {
    const m = t.match(/[A-Z0-9]{8,}/i);
    return { tracking: m ? m[0] : "", tracking_url: t };
  }
  return { tracking: t, tracking_url: TRACK[carrier] ? TRACK[carrier] + encodeURIComponent(t) : "" };
}

Deno.serve(handler(async (req) => {
  const me = await requireAdmin(req);
  const b = await req.json();
  const act = String(b.action ?? "");
  const ids: number[] = (Array.isArray(b.ids) ? b.ids : [b.id]).map(Number).filter(Boolean);
  if (!ids.length) return fail("No hay pedidos seleccionados");
  const mail = b.mail !== false && b.mail !== "false";
  const sb = admin();
  const { data: orders, error } = await sb.from("orders").select("*").in("id", ids);
  if (error) return fail(error.message);
  const who = me.name || "Administrador";
  let done = 0, mailed = 0;
  const skipped: number[] = [];

  for (const o of orders ?? []) {
    if (FROM[act] && !FROM[act].includes(o.status)) { skipped.push(o.id); continue; }
    const now = new Date().toISOString();
    let patch: Record<string, unknown> = {};
    let to = o.status, detail = "", subject = "", text = "";
    const hi = `Hola ${o.name}:\n\n`;

    if (act === "preparar") {
      to = "preparado"; patch = { status: to, prepared_at: now };
      detail = "Pedido preparado y embalado";
      subject = `Tu pedido LC-${o.id} está preparado`;
      text = hi + `Tu pedido LC-${o.id} ya está preparado y embalado en nuestro obrador de Aller.\n\nEn cuanto lo recoja la agencia de transporte te enviaremos otro correo con el enlace para seguir el envío.` + sign;
    } else if (act === "enviar") {
      const carrier = String(b.carrier ?? "").trim();
      if (!carrier) return fail("Elige el transportista");
      const tr = ids.length === 1 ? trackInfo(carrier, b.tracking) : { tracking: "", tracking_url: "" };
      const deliver_on = b.deliver_on ? day(b.deliver_on) : new Date(Date.now() + 48 * 3600e3).toISOString();
      to = "enviado";
      patch = { status: to, carrier, ...tr, sent_at: now, deliver_on, eta: deliver_on.slice(0, 10), incident: "", incident_at: null,
                prepared_at: o.prepared_at ?? now };
      detail = `Enviado con ${carrier}${tr.tracking ? " · nº " + tr.tracking : ""} · entrega prevista ${ddmm(deliver_on)}`;
      subject = `Tu pedido LC-${o.id} va de camino`;
      text = hi + `Tu pedido LC-${o.id} ya ha salido de nuestro obrador y está en manos de ${carrier}.\n\n` +
        (tr.tracking_url ? `Sigue tu envío aquí:\n${tr.tracking_url}\n\n` : "") +
        (tr.tracking ? `Nº de seguimiento: ${tr.tracking}\n` : "") +
        `Entrega prevista: ${fLong(deliver_on)}\nDirección: ${o.address}, ${o.cp} ${o.city} (${o.province})` + sign;
    } else if (act === "incidencia") {
      const inc = String(b.text ?? "").trim();
      if (!inc) return fail("Describe la incidencia");
      const deliver_on = b.deliver_on ? day(b.deliver_on) : o.deliver_on;
      to = "incidencia"; patch = { status: to, incident: inc, incident_at: now, deliver_on, eta: deliver_on ? String(deliver_on).slice(0, 10) : o.eta };
      detail = inc + (deliver_on ? ` · nueva entrega ${ddmm(deliver_on)}` : "");
      subject = `Aviso sobre el envío de tu pedido LC-${o.id}`;
      text = hi + `La agencia de transporte${o.carrier ? " (" + o.carrier + ")" : ""} nos informa de una incidencia con tu pedido LC-${o.id}:\n\n${inc}\n\n` +
        (deliver_on ? `Nueva fecha de entrega prevista: ${fLong(deliver_on)}\n\n` : "") +
        (o.tracking_url ? `Puedes seguir el envío aquí:\n${o.tracking_url}\n\n` : "") +
        `Sentimos las molestias. Si necesitas algo, responde a este correo o escríbenos desde la app:\n${APP_URL}` + sign;
    } else if (act === "entregar") {
      to = "entregado"; patch = { status: to, delivered_at: now };
      detail = "Marcado como entregado";
      subject = `Tu pedido LC-${o.id} ha sido entregado`;
      text = hi + `Tu pedido LC-${o.id} figura como entregado. ¡Que lo disfrutes!\n\nSi hay cualquier problema con él, escríbenos desde la app:\n${APP_URL}` + sign;
    } else if (act === "cancelar") {
      const why = String(b.text ?? "").trim();
      to = "cancelado"; patch = { status: to, cancelled_at: now };
      detail = "Pedido cancelado" + (why ? " · " + why : "");
      subject = `Tu pedido LC-${o.id} ha sido cancelado`;
      text = hi + `Tu pedido LC-${o.id} ha sido cancelado.` + (why ? `\n\nMotivo: ${why}` : "") +
        (o.paid_at ? "\n\nSi ya lo habías pagado, te devolveremos el importe en el mismo medio de pago." : "") +
        `\n\nPara cualquier duda, escríbenos desde la app:\n${APP_URL}` + sign;
    } else if (act === "editar") {
      const f = b.fields ?? {};
      const changes: string[] = [];
      const set = (k: string, v: unknown, label: string, show = String(v)) => {
        if (v === undefined || String(v ?? "") === String(o[k] ?? "")) return;
        patch[k] = v; changes.push(`${label}: ${show || "—"}`);
      };
      if (f.status && ST[f.status]) set("status", f.status, "Estado", ST[f.status]);
      if (f.carrier !== undefined) set("carrier", String(f.carrier), "Transportista");
      if (f.tracking !== undefined) {
        const tr = trackInfo(String(f.carrier ?? o.carrier ?? ""), f.tracking);
        set("tracking", tr.tracking, "Nº seguimiento");
        set("tracking_url", tr.tracking_url, "Enlace de seguimiento");
      }
      if (f.deliver_on !== undefined) {
        const v = f.deliver_on ? day(f.deliver_on) : null;
        if ((v ?? "").slice(0, 10) !== String(o.deliver_on ?? "").slice(0, 10)) {
          patch.deliver_on = v; patch.eta = v ? v.slice(0, 10) : null;
          changes.push(`Entrega prevista: ${v ? ddmm(v) : "—"}`);
        }
      }
      if (f.incident !== undefined) set("incident", String(f.incident), "Incidencia");
      if (f.notes !== undefined) set("notes", String(f.notes), "Notas");
      if (patch.status) {
        const s = String(patch.status);
        if (s === "preparado" && !o.prepared_at) patch.prepared_at = now;
        if (s === "enviado" && !o.sent_at) { patch.sent_at = now; if (!patch.deliver_on && !o.deliver_on) patch.deliver_on = new Date(Date.now() + 48 * 3600e3).toISOString(); }
        if (s === "entregado") patch.delivered_at = now;
        if (s === "cancelado") patch.cancelled_at = now;
        if (s === "incidencia" && !o.incident_at) patch.incident_at = now;
        to = s;
      }
      if (!changes.length && !b.note) { skipped.push(o.id); continue; }
      detail = "Edición manual · " + [...changes, b.note ? String(b.note) : ""].filter(Boolean).join(" · ");
      subject = `Actualización de tu pedido LC-${o.id}`;
      const n = { ...o, ...patch };
      text = hi + `Hemos actualizado tu pedido LC-${o.id}.\n\nEstado: ${ST[n.status]}` +
        (n.carrier ? `\nTransportista: ${n.carrier}` : "") + (n.tracking_url ? `\nSeguimiento: ${n.tracking_url}` : n.tracking ? `\nNº de seguimiento: ${n.tracking}` : "") +
        (n.deliver_on && ["enviado", "incidencia"].includes(n.status) ? `\nEntrega prevista: ${fLong(n.deliver_on)}` : "") +
        (n.status === "incidencia" && n.incident ? `\nIncidencia: ${n.incident}` : "") +
        (b.note ? `\n\n${b.note}` : "") + sign;
    } else return fail("Acción desconocida");

    const { error: e2 } = await sb.from("orders").update(patch).eq("id", o.id);
    if (e2) return fail(e2.message);
    let ok = false;
    if (mail && subject) ok = await sendMail(o.email, subject, text);
    if (ok) mailed++;
    await sb.from("order_events").insert({
      order_id: o.id, actor: "admin", actor_name: who, from_status: o.status, to_status: to,
      detail: detail + (mail && !ok ? " · el correo no se pudo enviar" : ""), mailed: ok,
    });
    done++;
  }
  return json({ ok: true, done, mailed, skipped });
}));
