-- DATOS DE PRUEBA para revisar la app (pedidos en todos los estados, por toda España, y mensajes).
-- Se reconocen porque las notas empiezan por «Pedido de prueba» y los correos son
-- embutidoslacorrainaaller+nombre@gmail.com (llegan al Gmail de la tienda).
-- Para quitarlos: supabase/limpieza/borrar_datos_de_prueba.sql
do $$
declare
  ship numeric := coalesce((select ship_cost from public.settings where id = 1), 0);
  free numeric := coalesce((select ship_free from public.settings where id = 1), 0);
  prods bigint[] := array(select id from public.products where not coalesce(deleted, false) order by id);
  np int := coalesce(array_length(prods, 1), 0);
  test_uid uuid := (select id from public.profiles where email = 'embutidoslacorrainaaller+prueba@gmail.com' limit 1);
  -- nombre, usuario de correo, teléfono, dirección, CP, población, provincia, estado, días atrás, pago, nº de líneas
  o record;
  oid bigint; sub numeric; sc numeric; k int; pid bigint; q int; pr numeric; pn text; t timestamptz;
begin
  if np = 0 then raise notice 'Sin productos: no se crean pedidos de prueba'; return; end if;

  for o in select * from (values
    ('María Fernández',  'maria',   '600111222', 'Calle Uría 12, 3ºB',            '33003', 'Oviedo',          'Asturias',   'entregado',       58, 'Tarjeta', 3),
    ('Javier López',     'javier',  '600222333', 'Gran Vía 45, 2ºA',              '28013', 'Madrid',          'Madrid',     'entregado',       51, 'Bizum',   2),
    ('Laura Martínez',   'laura',   '600333444', 'Carrer de Mallorca 210',        '08036', 'Barcelona',       'Barcelona',  'entregado',       44, 'Tarjeta', 4),
    ('Pablo García',     'pablo',   '600444555', 'Avenida Ordoño II 8',           '24001', 'León',            'León',       'entregado',       37, 'Tarjeta', 1),
    ('Lucía Álvarez',    'lucia',   '600555666', 'Calle Colón 30',                '46004', 'Valencia',        'Valencia',   'entregado',       30, 'Bizum',   3),
    ('Andrés Suárez',    'andres',  '600666777', 'Calle Asunción 15',             '41011', 'Sevilla',         'Sevilla',    'incidencia',      21, 'Tarjeta', 2),
    ('Elena Rodríguez',  'elena',   '600777888', 'Paseo de Pereda 22',            '39004', 'Santander',       'Cantabria',  'enviado',          6, 'Tarjeta', 2),
    ('Diego Menéndez',   'diego',   '600888999', 'Gran Vía de Don Diego López 50','48011', 'Bilbao',          'Bizkaia',    'enviado',          5, 'Bizum',   3),
    ('Carmen Díaz',      'carmen',  '600999000', 'Rúa Real 18',                   '15003', 'A Coruña',        'A Coruña',   'enviado',          4, 'Tarjeta', 1),
    ('Sergio Muñiz',     'sergio',  '611000111', 'Calle Corrida 40',              '33206', 'Gijón',           'Asturias',   'enviado',          3, 'Tarjeta', 2),
    ('Ana Blanco',       'ana',     '611111222', 'Paseo Independencia 14',        '50004', 'Zaragoza',        'Zaragoza',   'pendiente_envio',  2, 'Bizum',   4),
    ('Raúl Iglesias',    'raul',    '611222333', 'Calle Larios 5',                '29005', 'Málaga',          'Málaga',     'pendiente_envio',  1, 'Tarjeta', 2),
    ('Cliente de prueba','prueba',  '600000000', 'Calle de prueba 1',             '33686', 'Moreda',          'Asturias',   'pendiente_envio',  1, 'Tarjeta', 3),
    ('Marta Sánchez',    'marta',   '611333444', 'Calle Santiago 9',              '47001', 'Valladolid',      'Valladolid', 'pendiente_envio',  0, 'Bizum',   1),
    ('Jorge Castro',     'jorge',   '611444555', 'Calle Mayor 3',                 '33630', 'Pola de Lena',    'Asturias',   'pendiente_pago',   0, 'Tarjeta', 2),
    ('Cliente de prueba','prueba',  '600000000', 'Calle de prueba 1',             '33686', 'Moreda',          'Asturias',   'pendiente_pago',   0, 'Bizum',   1),
    ('Nuria Vega',       'nuria',   '611555666', 'Avenida de la Constitución 7',  '18012', 'Granada',         'Granada',    'cancelado',       12, 'Tarjeta', 2),
    ('Cliente de prueba','prueba',  '600000000', 'Calle de prueba 1',             '33686', 'Moreda',          'Asturias',   'entregado',       25, 'Tarjeta', 2)
  ) v(nm, us, ph, ad, cp, ci, pv, st, dias, pay, nl)
  loop
    t := now() - make_interval(days => o.dias, hours => (o.nl * 3 + o.dias) % 9);
    insert into public.orders (created_at, user_id, name, email, phone, address, cp, city, province, notes,
                               subtotal, ship_cost, total, pay_method, status)
    values (t, case when o.us = 'prueba' then test_uid end, o.nm, 'embutidoslacorrainaaller+' || o.us || '@gmail.com', o.ph,
            o.ad, o.cp, o.ci, o.pv, 'Pedido de prueba', 0, 0, 0, o.pay, 'pendiente_pago')
    returning id into oid;

    sub := 0;
    for k in 1..o.nl loop
      pid := prods[1 + ((oid::int * 7 + k * 5) % np)];
      select name, price into pn, pr from public.products where id = pid;
      q := 1 + ((oid::int + k) % 3);
      if exists (select 1 from public.order_items where order_id = oid and product_id = pid) then continue; end if;
      insert into public.order_items (order_id, product_id, name, qty, unit_price) values (oid, pid, pn, q, pr);
      sub := sub + q * pr;
    end loop;
    sc := case when free > 0 and sub >= free then 0 else ship end;

    update public.orders set
      subtotal = sub, ship_cost = sc, total = sub + sc, status = o.st,
      paid_at  = case when o.st <> 'pendiente_pago' then t + interval '2 minutes' end,
      pay_ref  = case when o.st <> 'pendiente_pago' then 'PRUEBA' || oid end,
      carrier  = case when o.st in ('enviado','entregado','incidencia') then (array['Correos Express','SEUR','MRW','GLS'])[1 + oid::int % 4] else '' end,
      tracking = case when o.st in ('enviado','entregado','incidencia') then 'LC' || to_char(t, 'YYMMDD') || oid end,
      sent_at  = case when o.st in ('enviado','entregado','incidencia') then t + interval '1 day' end,
      eta      = case when o.st in ('enviado','entregado','incidencia') then (t + interval '3 days')::date end,
      delivered_at = case when o.st = 'entregado' then t + interval '3 days' end,
      notes    = case o.st when 'incidencia' then 'Pedido de prueba · Ausente en la entrega, la agencia lo intentará de nuevo'
                           when 'cancelado' then 'Pedido de prueba · Cancelado a petición del cliente'
                           else 'Pedido de prueba' end
    where id = oid;
  end loop;

  -- Mensajes: conversaciones sin leer, contestadas y una respuesta pendiente de leer por el cliente
  insert into public.messages (thread, name, sender, body, read, created_at) values
    ('embutidoslacorrainaaller+javier@gmail.com', 'Javier López', 'cliente', 'Hola, ¿hacéis lotes para regalo de empresa? Necesitaría unos 20 para Navidad.', true,  now() - interval '9 days'),
    ('embutidoslacorrainaaller+javier@gmail.com', 'Javier López', 'admin',   'Hola Javier, sí. Te preparamos un presupuesto con chorizo, morcilla y sidra. ¿Para qué fecha los necesitas?', true, now() - interval '9 days' + interval '3 hours'),
    ('embutidoslacorrainaaller+javier@gmail.com', 'Javier López', 'cliente', 'Para el 15 de diciembre, gracias.', false, now() - interval '2 days'),
    ('embutidoslacorrainaaller+andres@gmail.com', 'Andrés Suárez', 'cliente', 'Me ha llegado un aviso de la agencia pero no estaba en casa. ¿Cuándo lo vuelven a intentar?', false, now() - interval '20 hours'),
    ('embutidoslacorrainaaller+elena@gmail.com',  'Elena Rodríguez', 'cliente', '¿Cuánto tarda en llegar a Santander?', true, now() - interval '6 days'),
    ('embutidoslacorrainaaller+elena@gmail.com',  'Elena Rodríguez', 'admin',   'Normalmente 48-72 horas. Te avisaremos con el número de seguimiento.', true, now() - interval '6 days' + interval '1 hour'),
    ('embutidoslacorrainaaller+sofia@gmail.com',  'Sofía Prieto', 'cliente', '¿La morcilla lleva cebolla? Tengo una intolerancia.', false, now() - interval '3 hours');
  if test_uid is not null then
    insert into public.messages (thread, name, user_id, sender, body, read, created_at) values
      ('embutidoslacorrainaaller+prueba@gmail.com', 'Cliente de prueba', test_uid, 'cliente', '¿Puedo cambiar la dirección de mi último pedido?', true, now() - interval '1 day'),
      ('embutidoslacorrainaaller+prueba@gmail.com', 'Cliente de prueba', test_uid, 'admin',   'Claro, dinos la nueva dirección y lo cambiamos antes de enviarlo.', false, now() - interval '20 hours');
  end if;
end $$;
