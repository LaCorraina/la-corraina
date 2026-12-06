// Aviso de Redsys (servidor a servidor): comprueba la firma y marca el pedido como cobrado
import { admin, eur, sendMail, settings } from "../_shared/util.ts";
import { fromB64, sign, urlSafe } from "../_shared/redsys.ts";

Deno.serve(async (req) => {
  try {
    const form = await req.formData();
    const params = String(form.get("Ds_MerchantParameters") ?? "");
    const sig = String(form.get("Ds_Signature") ?? "");
    const key = Deno.env.get("REDSYS_KEY");
    if (!params || !sig || !key) return new Response("bad request", { status: 400 });
    const d = fromB64(params);
    const order = d.Ds_Order ?? d.DS_ORDER;
    if (urlSafe(sign(params, order, key)) !== urlSafe(sig)) return new Response("bad signature", { status: 400 });
    const resp = Number(d.Ds_Response ?? d.DS_RESPONSE ?? 9999);
    const oid = Number(decodeURIComponent(d.Ds_MerchantData ?? d.DS_MERCHANTDATA ?? "0"));
    if (resp >= 0 && resp <= 99 && oid) {
      const sb = admin();
      const { data: ok } = await sb.rpc("confirm_payment", { oid, ref: String(d.Ds_AuthorisationCode ?? order) });
      if (ok) {
        const { data: o } = await sb.from("orders").select("*").eq("id", oid).single();
        const { data: items } = await sb.from("order_items").select("*").eq("order_id", oid);
        const lines = (items ?? []).map((i) => `· ${i.qty} × ${i.name} — ${eur(i.qty * i.unit_price)}`).join("\n");
        await sendMail(o.email, `Pedido LC-${oid} confirmado`,
          `Hola ${o.name}:\n\nHemos recibido tu pago de ${eur(o.total)} (${o.pay_method}).\n\n${lines}\nEnvío: ${Number(o.ship_cost) ? eur(o.ship_cost) : "gratis"}\n\nTe avisaremos cuando salga hacia ${o.city}, con la fecha prevista de entrega.\n\nLa Corraina`);
        const s = await settings();
        const to = s.admin_email || Deno.env.get("SMTP_USER");
        if (to) await sendMail(to, `Nuevo pedido cobrado LC-${oid}`, `${o.name} (${o.email}) · ${eur(o.total)} · ${o.pay_method}\n${o.address}, ${o.cp} ${o.city}\n\n${lines}`);
      }
    }
    return new Response("ok");
  } catch (e) {
    return new Response(String(e), { status: 500 });
  }
});
