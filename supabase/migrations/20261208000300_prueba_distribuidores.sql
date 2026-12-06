-- DATOS DE PRUEBA: tres distribuidores con descuentos por artículo, pedidos en varios estados y mensajes.
-- Correos embutidoslacorrainaaller+dist…@gmail.com (llegan al Gmail de la tienda). Se crean sin contraseña:
-- para entrar con uno, desde Usuarios → Editar → «Enviar correo de contraseña».
-- Para quitarlos: supabase/limpieza/borrar_datos_de_prueba.sql
do $$
declare
  d record; uid uuid; oid bigint; t timestamptz; k int; pid bigint; q int; pr numeric; pn text; sub numeric; sc numeric;
  ship numeric := coalesce((select ship_cost from public.settings where id = 1), 0);
  free numeric := coalesce((select ship_free from public.settings where id = 1), 0);
  prods bigint[] := array(select id from public.products where not coalesce(deleted, false) order by id);
  np int := coalesce(array_length(prods, 1), 0);
  s record; n int := 0;
begin
  for d in select * from (values
    ('distnorte', 'Distribuciones Norte S.L.', '984111222', 'Polígono de Somonte, nave 12', '33393', 'Gijón',     'Asturias', 15),
    ('distleon',  'Ultramarinos El Bierzo',    '987222333', 'Avenida de España 40',         '24400', 'Ponferrada','León',     10),
    ('distmad',   'Gourmet Asturias Madrid',   '911333444', 'Calle de Ayala 88',            '28001', 'Madrid',    'Madrid',   20)
  ) v(us, nm, ph, ad, cp, ci, pv, base)
  loop
    if exists (select 1 from auth.users where email = 'embutidoslacorrainaaller+' || d.us || '@gmail.com') then continue; end if;
    uid := gen_random_uuid();
    insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                            raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                            confirmation_token, recovery_token, email_change_token_new, email_change)
    values ('00000000-0000-0000-0000-000000000000', uid, 'authenticated', 'authenticated',
            'embutidoslacorrainaaller+' || d.us || '@gmail.com', '', now(),
            '{"provider":"email","providers":["email"]}'::jsonb,
            jsonb_build_object('name', d.nm, 'phone', d.ph, 'address', d.ad, 'cp', d.cp, 'city', d.ci, 'province', d.pv),
            now() - interval '60 days', now(), '', '', '', '');
    insert into auth.identities (id, user_id, provider_id, provider, identity_data, created_at, updated_at)
    values (gen_random_uuid(), uid, uid::text, 'email',
            jsonb_build_object('sub', uid::text, 'email', 'embutidoslacorrainaaller+' || d.us || '@gmail.com', 'email_verified', true),
            now(), now());
    update public.profiles set role = 'distribuidor', created_at = now() - interval '60 days' where id = uid;

    -- Descuento en cada artículo: el base del distribuidor ±5 según el artículo
    insert into public.product_dist (product_id, user_id, pct)
      select p, uid, greatest(0, d.base + ((p::int % 3) - 1) * 5) from unnest(prods) p
      on conflict do nothing;

    -- Pedidos del distribuidor en distintos estados
    for s in select * from (values ('entregado', 45), ('entregado', 25), ('enviado', 2), ('preparado', 1), ('pendiente_preparacion', 0)) x(st, dias) loop
      if np = 0 then exit; end if;
      n := n + 1;
      t := now() - make_interval(days => s.dias, hours => n % 7);
      insert into public.orders (created_at, user_id, name, email, phone, address, cp, city, province, notes, nif, company,
                                 subtotal, ship_cost, total, pay_method, status)
      values (t, uid, d.nm, 'embutidoslacorrainaaller+' || d.us || '@gmail.com', d.ph, d.ad, d.cp, d.ci, d.pv,
              'Pedido de prueba · distribuidor', 'B' || lpad((n * 7919 % 99999999)::text, 8, '0'), d.nm,
              0, 0, 0, 'Tarjeta', 'pendiente_pago')
      returning id into oid;
      sub := 0;
      for k in 1..4 loop
        pid := prods[1 + ((oid::int * 5 + k * 3) % np)];
        if exists (select 1 from public.order_items where order_id = oid and product_id = pid) then continue; end if;
        select p.name, public.buyer_price(p, uid) into pn, pr from public.products p where p.id = pid;
        q := 6 + ((oid::int + k) % 4) * 6;            -- cantidades de distribuidor: 6, 12, 18, 24
        insert into public.order_items (order_id, product_id, name, qty, unit_price) values (oid, pid, pn, q, pr);
        sub := sub + q * pr;
      end loop;
      sc := case when free > 0 and sub >= free then 0 else ship end;
      update public.orders set subtotal = sub, ship_cost = sc, total = sub + sc, status = s.st,
        paid_at = t + interval '3 minutes', pay_ref = 'PRUEBA' || oid,
        prepared_at = case when s.st in ('preparado','enviado','entregado') then t + interval '1 day' end,
        carrier = case when s.st in ('enviado','entregado') then (array['SEUR','MRW','Correos Express'])[1 + oid::int % 3] else '' end,
        tracking = case when s.st in ('enviado','entregado') then 'LCD' || oid || '00' else '' end,
        sent_at = case when s.st in ('enviado','entregado') then t + interval '1 day 4 hours' end,
        deliver_on = case when s.st = 'enviado' then now() + interval '1 day' when s.st = 'entregado' then t + interval '3 days' end,
        delivered_at = case when s.st = 'entregado' then t + interval '3 days' end
      where id = oid;
      update public.orders set eta = deliver_on::date where id = oid and deliver_on is not null;

      -- Historial
      insert into public.order_events (order_id, at, actor, actor_name, to_status, detail)
        values (oid, t, 'cliente', d.nm, 'pendiente_pago', 'Pedido creado · Tarjeta · precio de distribuidor');
      insert into public.order_events (order_id, at, actor, actor_name, from_status, to_status, detail, mailed)
        values (oid, t + interval '3 minutes', 'automatico', 'Pasarela de pago', 'pendiente_pago', 'pendiente_preparacion', 'Pago confirmado · ref. PRUEBA' || oid, true);
      if s.st in ('preparado','enviado','entregado') then
        insert into public.order_events (order_id, at, actor, actor_name, from_status, to_status, detail, mailed)
          values (oid, t + interval '1 day', 'admin', 'La Corraina', 'pendiente_preparacion', 'preparado', 'Pedido preparado y embalado', true);
      end if;
      if s.st in ('enviado','entregado') then
        insert into public.order_events (order_id, at, actor, actor_name, from_status, to_status, detail, mailed)
          select oid, sent_at, 'admin', 'La Corraina', 'preparado', 'enviado', 'Enviado con ' || carrier || ' · nº ' || tracking, true from public.orders where id = oid;
      end if;
      if s.st = 'entregado' then
        insert into public.order_events (order_id, at, actor, actor_name, from_status, to_status, detail)
          select oid, delivered_at, 'automatico', 'Entrega automática', 'enviado', 'entregado', 'Marcado como entregado automáticamente en la fecha prevista' from public.orders where id = oid;
      end if;
    end loop;
  end loop;

  -- Mensajes de distribuidores
  insert into public.messages (thread, name, user_id, sender, body, read, created_at)
  select 'embutidoslacorrainaaller+distnorte@gmail.com', 'Distribuciones Norte S.L.', id, 'cliente',
         '¿Podéis servirnos 40 ristras de chorizo para la semana que viene? Sería para la campaña de Navidad.', false, now() - interval '5 hours'
  from auth.users where email = 'embutidoslacorrainaaller+distnorte@gmail.com'
    and not exists (select 1 from public.messages where thread = 'embutidoslacorrainaaller+distnorte@gmail.com');
  insert into public.messages (thread, name, user_id, sender, body, read, created_at)
  select 'embutidoslacorrainaaller+distleon@gmail.com', 'Ultramarinos El Bierzo', id, x.sender, x.body, true, now() - x.ago
  from auth.users, (values ('cliente', '¿El descuento de distribuidor se aplica también a los artículos en oferta?', interval '3 days'),
                           ('admin',   'Sí: tu descuento se resta del precio de oferta. En la tienda ya ves el precio final que pagas.', interval '3 days' - interval '2 hours')) x(sender, body, ago)
  where email = 'embutidoslacorrainaaller+distleon@gmail.com'
    and not exists (select 1 from public.messages where thread = 'embutidoslacorrainaaller+distleon@gmail.com');
end $$;
