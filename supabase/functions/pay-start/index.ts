// Prepara el pago de un pedido en la pasarela segura de Redsys (tarjeta o Bizum).
// Con { action: "status" } (solo administradores) dice qué datos de Redsys están configurados, sin mostrarlos.
import { admin, APP_URL, caller, fail, handler, json, requireAdmin, settings, smtpPass, smtpUser } from "../_shared/util.ts";
import { redsysCfg, redsysStatus, sign, toB64 } from "../_shared/redsys.ts";

Deno.serve(handler(async (req) => {
  const b = await req.json();
  if (b.action === "status") {
    await requireAdmin(req);
    const s = await settings();
    return json({
      ...redsysStatus(),
      mode: s.pay_mode === "real" ? "real" : "pruebas",
      notifyUrl: `${Deno.env.get("SUPABASE_URL")}/functions/v1/pay-notify`,
      smtp: !!(smtpUser() && smtpPass()),
    });
  }
  const sb = admin();
  const { data: o } = await sb.from("orders").select("*").eq("id", Number(b.order_id)).single();
  if (!o) return fail("Pedido no encontrado");
  const me = await caller(req);
  const owner = (me && o.user_id === me.id) || (!o.user_id && b.guest_token && o.guest_token === b.guest_token);
  if (!owner) return fail("No puedes pagar este pedido", 403);
  if (o.status !== "pendiente_pago") return fail("Este pedido ya está pagado");
  const s = await settings();
  const c = redsysCfg(s.pay_mode, o.pay_method);
  if (!c.fuc || !c.key) return fail("El pago online aún no está configurado. Inténtalo más tarde.");

  // Nº de pedido Redsys: 4 primeros dígitos numéricos, máx. 12, único por intento
  const dsOrder = (String(o.id).padStart(4, "0") + String(Date.now()).slice(-6)).slice(0, 12);
  const back = (r: string) => `${APP_URL}?pago=${r}&pedido=${o.id}#mis`;
  const p: Record<string, string> = {
    DS_MERCHANT_AMOUNT: String(Math.round(Number(o.total) * 100)),
    DS_MERCHANT_ORDER: dsOrder,
    DS_MERCHANT_MERCHANTCODE: c.fuc,
    DS_MERCHANT_CURRENCY: "978",
    DS_MERCHANT_TRANSACTIONTYPE: "0",
    DS_MERCHANT_TERMINAL: c.term,
    DS_MERCHANT_MERCHANTURL: `${Deno.env.get("SUPABASE_URL")}/functions/v1/pay-notify`,
    DS_MERCHANT_URLOK: back("ok"),
    DS_MERCHANT_URLKO: back("ko"),
    DS_MERCHANT_MERCHANTDATA: String(o.id),
    DS_MERCHANT_MERCHANTNAME: "La Corraina",
    DS_MERCHANT_PRODUCTDESCRIPTION: `Pedido LC-${o.id}`,
    DS_MERCHANT_CONSUMERLANGUAGE: "001",
  };
  if (o.pay_method === "Bizum") p.DS_MERCHANT_PAYMETHODS = "z";
  const params = toB64(p);
  return json({
    url: c.url,
    fields: { Ds_SignatureVersion: "HMAC_SHA256_V1", Ds_MerchantParameters: params, Ds_Signature: sign(params, dsOrder, c.key) },
  });
}));
