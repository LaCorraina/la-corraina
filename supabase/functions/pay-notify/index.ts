// Aviso de Redsys (servidor a servidor): comprueba la firma y el importe y marca el pedido como cobrado.
// Los pagos rechazados o cancelados quedan anotados en el historial del pedido.
import { admin, eur, notifyAdmins, sendMail, settings } from "../_shared/util.ts";
import { fromB64, redsysKeys, sign, urlSafe } from "../_shared/redsys.ts";

const RESP: Record<string, string> = {
  "0101": "tarjeta caducada", "0102": "tarjeta bloqueada", "0116": "saldo insuficiente", "0118": "tarjeta no registrada",
  "0129": "código de seguridad incorrecto", "0180": "tarjeta no admitida", "0184": "fallo en la autenticación del titular",
  "0190": "denegado por el banco", "0191": "fecha de caducidad errónea", "9915": "el cliente canceló el pago",
  "9673": "el cliente canceló el pago", "9064": "número de tarjeta incorrecto", "9104": "operación no permitida",
};

Deno.serve(async (req) => {
  try {
    const form = await req.formData();
    const params = String(form.get("Ds_MerchantParameters") ?? "");
    const sig = String(form.get("Ds_Signature") ?? "");
    const keys = redsysKeys();
    if (!params || !sig || !keys.length) return new Response("bad request", { status: 400 });
    const d = fromB64(params);
    const order = d.Ds_Order ?? d.DS_ORDER;
    if (!keys.some((k) => urlSafe(sign(params, order, k)) === urlSafe(sig))) return new Response("bad signature", { status: 400 });
    const code = String(d.Ds_Response ?? d.DS_RESPONSE ?? "9999").padStart(4, "0");
    const resp = Number(code);
    const oid = Number(decodeURIComponent(d.Ds_MerchantData ?? d.DS_MERCHANTDATA ?? "0"));
    if (!oid) return new Response("ok");
    const sb = admin();
    const { data: o0 } = await sb.from("orders").select("*").eq("id", oid).single();
    if (!o0) return new Response("ok");
    const amount = Number(d.Ds_Amount ?? d.DS_AMOUNT ?? -1), due = Math.round(Number(o0.total) * 100);
    const method = o0.pay_method;
    const log = (detail: string) => sb.from("order_events").insert({ order_id: oid, actor: "automatico", actor_name: "Pasarela de pago", detail });

    if (resp >= 0 && resp <= 99) {
      if (amount !== due) {
        await log(`Pago recibido por un importe distinto: ${eur(amount / 100)} en lugar de ${eur(due / 100)} · ref. ${order}. Revísalo en Redsys.`);
        await notifyAdmins(await settings(), `Revisar pago del pedido LC-${oid}`, `Redsys ha cobrado ${eur(amount / 100)} pero el pedido LC-${oid} es de ${eur(due / 100)}. No se ha marcado como cobrado: revísalo en el panel de Redsys.`);
        return new Response("ok");
      }
      const { data: ok } = await sb.rpc("confirm_payment", { oid, ref: String(d.Ds_AuthorisationCode ?? order).trim() });
      if (ok) {
        const { data: o } = await sb.from("orders").select("*").eq("id", oid).single();
        const { data: items } = await sb.from("order_items").select("*").eq("order_id", oid);
        const lines = (items ?? []).map((i) => `· ${i.qty} × ${i.name} — ${eur(i.qty * i.unit_price)}`).join("\n");
        await sendMail(o.email, `Pedido LC-${oid} confirmado`,
          `Hola ${o.name}:\n\nHemos recibido tu pago de ${eur(o.total)} (${method}).\n\n${lines}\nEnvío: ${Number(o.ship_cost) ? eur(o.ship_cost) : "gratis"}\n\nTe avisaremos cuando salga hacia ${o.city}, con la fecha prevista de entrega.\n\nLa Corraina`);
        await notifyAdmins(await settings(), `Nuevo pedido cobrado LC-${oid}`, `${o.name} (${o.email}) · ${eur(o.total)} · ${method}\n${o.address}, ${o.cp} ${o.city}\n\n${lines}`);
      }
    } else if (o0.status === "pendiente_pago") {
      await log(`Pago no completado (${method}) · código ${code}${RESP[code] ? " · " + RESP[code] : ""}. El pedido sigue pendiente de pago.`);
    }
    return new Response("ok");
  } catch (e) {
    return new Response(String(e), { status: 500 });
  }
});
