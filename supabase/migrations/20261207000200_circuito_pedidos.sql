-- Nuevo circuito de pedidos y envíos:
--   pendiente_pago → pendiente_preparacion (pago confirmado) → preparado → enviado
--   → (incidencia) → entregado (automático 48 h tras el envío o en la fecha fijada) · cancelado
-- Todo movimiento queda en order_events. El stock deja de usarse.

-- ---------- Estados y campos nuevos ----------
alter table public.orders drop constraint if exists orders_status_check;
update public.orders set status = 'pendiente_preparacion' where status = 'pendiente_envio';
alter table public.orders add constraint orders_status_check check (status in
  ('pendiente_pago','pendiente_preparacion','preparado','enviado','incidencia','entregado','cancelado'));
alter table public.orders
  add column if not exists prepared_at timestamptz,
  add column if not exists tracking_url text default '',
  add column if not exists incident text default '',
  add column if not exists incident_at timestamptz,
  add column if not exists deliver_on timestamptz,
  add column if not exists cancelled_at timestamptz;

-- ---------- Historial ----------
create table if not exists public.order_events (
  id bigint generated always as identity primary key,
  order_id bigint not null references public.orders(id) on delete cascade,
  at timestamptz not null default now(),
  actor text not null default 'automatico' check (actor in ('admin','automatico','cliente')),
  actor_name text not null default '',
  from_status text, to_status text,
  detail text not null default '',
  mailed boolean not null default false
);
create index if not exists order_events_order on public.order_events(order_id, at);
alter table public.order_events enable row level security;
drop policy if exists "admin historial" on public.order_events;
create policy "admin historial" on public.order_events for select using (public.is_admin());
revoke insert, update, delete on public.order_events from anon, authenticated;
grant select on public.order_events to authenticated;

-- ---------- Crear pedido: sin control de stock y con registro ----------
create or replace function public.place_order(o jsonb, items jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  s settings; it jsonb; p products; sub numeric := 0; ship numeric; oid bigint; tok uuid; q int;
begin
  select * into s from settings where id = 1;
  if jsonb_array_length(items) = 0 then raise exception 'La cesta está vacía'; end if;
  if (o->>'pay_method') = 'Tarjeta' and not s.card_on then raise exception 'Pago con tarjeta desactivado'; end if;
  if (o->>'pay_method') = 'Bizum' and not s.bizum_on then raise exception 'Bizum desactivado'; end if;
  for it in select * from jsonb_array_elements(items) loop
    select * into p from products where id = (it->>'id')::bigint and visible and not deleted;
    q := (it->>'qty')::int;
    if p.id is null then raise exception 'Un artículo ya no está disponible'; end if;
    if q < 1 or q > 99 then raise exception 'Cantidad no válida para %', p.name; end if;
    sub := sub + final_price(p) * q;
  end loop;
  ship := case when s.ship_free > 0 and sub >= s.ship_free then 0 else s.ship_cost end;
  tok := case when auth.uid() is null then gen_random_uuid() else null end;
  insert into orders (user_id, guest_token, name, email, phone, address, cp, city, province, notes, nif, company,
                      subtotal, ship_cost, total, pay_method)
  values (auth.uid(), tok, o->>'name', lower(o->>'email'), o->>'phone', o->>'address', o->>'cp', o->>'city',
          o->>'province', coalesce(o->>'notes',''), coalesce(o->>'nif',''), coalesce(o->>'company',''),
          sub, ship, sub + ship, o->>'pay_method')
  returning id into oid;
  for it in select * from jsonb_array_elements(items) loop
    select * into p from products where id = (it->>'id')::bigint;
    insert into order_items values (oid, p.id, p.name, (it->>'qty')::int, final_price(p));
  end loop;
  insert into order_events (order_id, actor, actor_name, to_status, detail)
    values (oid, 'cliente', coalesce(o->>'name',''), 'pendiente_pago', 'Pedido creado · ' || (o->>'pay_method'));
  return jsonb_build_object('id', oid, 'total', sub + ship, 'guest_token', tok);
end $$;
grant execute on function public.place_order(jsonb, jsonb) to anon, authenticated;

-- ---------- Pago confirmado: pasa a pendiente de preparación ----------
create or replace function public.confirm_payment(oid bigint, ref text) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  update orders set status = 'pendiente_preparacion', paid_at = now(), pay_ref = ref
    where id = oid and status = 'pendiente_pago';
  if not found then return false; end if;
  insert into order_events (order_id, actor, actor_name, from_status, to_status, detail, mailed)
    values (oid, 'automatico', 'Pasarela de pago', 'pendiente_pago', 'pendiente_preparacion',
            'Pago confirmado · ref. ' || coalesce(ref, ''), true);
  return true;
end $$;
revoke execute on function public.confirm_payment(bigint, text) from public, anon, authenticated;

-- ---------- Entrega automática ----------
create or replace function public.auto_deliver() returns int
language plpgsql security definer set search_path = public as $$
declare r record; n int := 0;
begin
  for r in select id, status from orders
           where status in ('enviado','incidencia')
             and coalesce(deliver_on, sent_at + interval '48 hours') <= now()
           for update skip locked loop
    update orders set status = 'entregado', delivered_at = now() where id = r.id;
    insert into order_events (order_id, actor, actor_name, from_status, to_status, detail)
      values (r.id, 'automatico', 'Entrega automática', r.status, 'entregado',
              'Marcado como entregado automáticamente en la fecha prevista');
    n := n + 1;
  end loop;
  return n;
end $$;
revoke execute on function public.auto_deliver() from public, anon, authenticated;

create extension if not exists pg_cron;
do $$ begin
  perform cron.unschedule('entrega-automatica') where exists (select 1 from cron.job where jobname = 'entrega-automatica');
  perform cron.schedule('entrega-automatica', '5 * * * *', 'select public.auto_deliver()');
end $$;

-- ---------- Adaptar los pedidos existentes (incluidos los de prueba) ----------
update public.orders set deliver_on = coalesce(eta::timestamptz + interval '12 hours', sent_at + interval '48 hours')
  where status in ('enviado','incidencia') and deliver_on is null;
-- Los de prueba enviados recientemente se entregan dentro de unos días para poder verlos
update public.orders set deliver_on = now() + make_interval(days => 1 + (id % 3)::int)
  where notes like 'Pedido de prueba%' and status in ('enviado','incidencia');
update public.orders set incident = 'Ausente en la entrega, la agencia lo intentará de nuevo', incident_at = sent_at + interval '1 day',
  tracking_url = 'https://www.correosexpress.com/url-seguimiento'
  where notes like 'Pedido de prueba · Ausente%' and status = 'incidencia';
update public.orders set prepared_at = coalesce(sent_at - interval '3 hours', paid_at + interval '1 day')
  where status in ('enviado','incidencia','entregado') and prepared_at is null;
update public.orders set cancelled_at = created_at + interval '1 day' where status = 'cancelado' and cancelled_at is null;
-- Dos pedidos de prueba pasan a «preparado» para ver la pestaña de Envíos
update public.orders set status = 'preparado', prepared_at = now() - interval '2 hours'
  where id in (select id from public.orders where notes like 'Pedido de prueba%' and status = 'pendiente_preparacion'
               order by id limit 2);

-- Historial reconstruido para los pedidos que ya existían
insert into public.order_events (order_id, at, actor, actor_name, to_status, detail)
  select id, created_at, 'cliente', name, 'pendiente_pago', 'Pedido creado · ' || pay_method from public.orders o
  where not exists (select 1 from public.order_events e where e.order_id = o.id);
insert into public.order_events (order_id, at, actor, actor_name, from_status, to_status, detail, mailed)
  select id, paid_at, 'automatico', 'Pasarela de pago', 'pendiente_pago', 'pendiente_preparacion', 'Pago confirmado · ref. ' || coalesce(pay_ref,''), true
  from public.orders where paid_at is not null;
insert into public.order_events (order_id, at, actor, actor_name, from_status, to_status, detail, mailed)
  select id, prepared_at, 'admin', 'La Corraina', 'pendiente_preparacion', 'preparado', 'Pedido preparado y embalado', true
  from public.orders where prepared_at is not null;
insert into public.order_events (order_id, at, actor, actor_name, from_status, to_status, detail, mailed)
  select id, sent_at, 'admin', 'La Corraina', 'preparado', 'enviado',
         'Enviado con ' || carrier || ' · seguimiento ' || tracking, true
  from public.orders where sent_at is not null;
insert into public.order_events (order_id, at, actor, actor_name, from_status, to_status, detail, mailed)
  select id, incident_at, 'admin', 'La Corraina', 'enviado', 'incidencia',
         incident || ' · nueva entrega ' || to_char(deliver_on, 'DD/MM/YYYY'), true
  from public.orders where incident_at is not null;
insert into public.order_events (order_id, at, actor, actor_name, from_status, to_status, detail)
  select id, delivered_at, 'automatico', 'Entrega automática', 'enviado', 'entregado', 'Marcado como entregado en la fecha prevista'
  from public.orders where delivered_at is not null;
insert into public.order_events (order_id, at, actor, actor_name, from_status, to_status, detail)
  select id, cancelled_at, 'admin', 'La Corraina', 'pendiente_preparacion', 'cancelado', 'Cancelado a petición del cliente'
  from public.orders where cancelled_at is not null;
