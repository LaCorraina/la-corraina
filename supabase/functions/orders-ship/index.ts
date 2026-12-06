// Pasar pedidos a "enviado" y avisar al cliente con la previsión de entrega
import { admin, fail, fLong, handler, json, requireAdmin, sendMail } from "../_shared/util.ts";

const DAYS: Record<string, number> = { "SEUR": 1, "Correos Express": 2, "MRW": 1 };
function addBiz(n: number) {
  const d = new Date();
  while (n > 0) { d.setDate(d.getDate() + 1); if (d.getDay() % 6) n--; }
  return d;
}
const ymd = (d: Date) => d.toISOString().slice(0, 10);

Deno.serve(handler(async (req) => {
  await requireAdmin(req);
  const b = await req.json();
  const ids: number[] = (b.ids ?? []).map(Number);
  const carrier = String(b.carrier ?? "");
  if (!ids.length || !carrier) return fail("Faltan pedidos o transportista");
  const sb = admin();
  const { data: orders } = await sb.from("orders").select("*").in("id", ids).eq("status", "pendiente_envio");
  let sent = 0;
  for (const o of orders ?? []) {
    const tracking = (ids.length === 1 && b.tracking) ? String(b.tracking) :
      carrier.slice(0, 3).toUpperCase() + String(o.id).padStart(5, "0") + Math.floor(Math.random() * 1e4).toString().padStart(4, "0");
    const eta = b.eta ? String(b.eta) : ymd(addBiz((DAYS[carrier] ?? 2) + (String(o.cp).startsWith("33") ? 0 : 1)));
    await sb.from("orders").update({ status: "enviado", carrier, tracking, eta, sent_at: new Date().toISOString() }).eq("id", o.id);
    await sendMail(o.email, `Tu pedido LC-${o.id} va de camino`,
      `Hola ${o.name}:\n\nTu pedido LC-${o.id} ya ha salido de nuestro obrador en Aller.\n\nTransportista: ${carrier}\nNº de seguimiento: ${tracking}\nEntrega prevista: ${fLong(eta + "T12:00:00")}\nDirección: ${o.address}, ${o.cp} ${o.city} (${o.province})\n\nGracias por tu compra.\nLa Corraina`);
    sent++;
  }
  return json({ ok: true, sent });
}));
