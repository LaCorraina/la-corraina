-- Artículos sin precio: se muestran como «Precio próximamente» y no se pueden comprar hasta tenerlo.
alter table public.products alter column price drop not null;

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
    if p.price is null or p.price <= 0 then raise exception '% aún no tiene precio', p.name; end if;
    if q < 1 or q > 99 then raise exception 'Cantidad no válida para %', p.name; end if;
    sub := sub + buyer_price(p, auth.uid()) * q;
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
    insert into order_items (order_id, product_id, name, qty, unit_price, list_price) values (oid, p.id, p.name, (it->>'qty')::int, buyer_price(p, auth.uid()), p.price);
  end loop;
  insert into order_events (order_id, actor, actor_name, to_status, detail)
    values (oid, 'cliente', coalesce(o->>'name',''), 'pendiente_pago', 'Pedido creado · ' || (o->>'pay_method')
            || case when exists (select 1 from profiles where id = auth.uid() and role = 'distribuidor') then ' · precio de distribuidor' else '' end);
  return jsonb_build_object('id', oid, 'total', sub + ship, 'guest_token', tok);
end $$;
grant execute on function public.place_order(jsonb, jsonb) to anon, authenticated;

-- Alta / edición de los 19 artículos de las etiquetas (11-12-2026).
-- Los que ya existían conservan su precio y sus fotos (la primera sigue siendo la principal) y se les añade la etiqueta.
-- Los nuevos quedan sin precio, con la foto de la etiqueta y visibles.
do $$
declare
  cat bigint := (select id from public.categories where name = 'Embutidos' order by id limit 1);
  nota text := ' Producto natural sin colorantes ni conservantes, elaborado con pimentón de la Vera, ajo morado de las Pedroñeras y sal ecológica. Producto sin gluten.';
  x record; pid bigint; d text; img text;
begin
  for x in select * from (values
    ('Chorizu de cerdo y toro', null, 'chorizu-cerdo-toro', 'magro de cerdo, ragouth de toro, tocino, pimentón, sal, ajo, vino tinto, orégano y tripa natural', true, false),
    ('Chorizu de cerdo y venao', null, 'chorizu-cerdo-venao', 'magro de cerdo, ragouth de ciervo, tocino, pimentón, sal, ajo, romero fresco, vino blanco, orégano y tripa natural', true, false),
    ('Chorizu de cerdo y jabalí', null, 'chorizu-cerdo-jabali', 'magro de cerdo, paleta de jabalí, tocino, pimentón, sal, ajo, romero fresco, vino blanco, orégano y tripa natural', true, false),
    ('Salchichón tomate y albahaca', null, 'salchichon-tomate-albahaca', 'magro de cerdo, tocino de cerdo, albahaca, tomate seco, sal, tomate concentrado, pimienta negra y tripa natural', false, false),
    ('Lomo adobado curado', null, 'lomo-adobado-curado', 'cabecero de lomo, vino blanco, sal, pimentón, ajo, hierbas aromáticas y tripa natural', true, false),
    ('Tocino adobado ahumado', 'Tocín saláu afumáu', 'tocino-adobado-ahumado', 'tocino de cerdo, pimentón, sal, ajo, orégano, laurel, romero y tomillo', false, false),
    ('Chorizu de corte dulce', null, 'chorizu-corte-dulce', 'magro de cerdo, tocino, pimentón, sal, ajo, orégano y tripa natural', false, false),
    ('Chorizu de corte picante', null, 'chorizu-corte-picante', 'magro de cerdo, tocino, pimentón, sal, ajo, orégano y tripa natural', false, false),
    ('Chorizu de corte rabia con habaneros', null, 'chorizu-corte-rabia-habaneros', 'magro de cerdo, tocino, pimentón, sal, ajo, chiles habaneros, orégano y tripa natural', false, false),
    ('Salchichón', 'Salchichón curado', 'salchichon', 'magro de cerdo, tocino, vino blanco, pimienta negra, sal, ajo, orégano, tomillo y tripa natural', false, false),
    ('Pitina', null, 'pitina', 'magro de cerdo, tocino, vino tinto, pimienta negra, sal, hinojo, ajo, orégano y harina de maíz', false, false),
    ('Costillas adobadas ahumadas', null, 'costillas-adobadas-ahumadas', 'costilla de cerdo, pimentón, sal, ajo, orégano y romero', false, false),
    ('Oreja curada ahumada', null, 'oreja-curada-ahumada', 'oreja de cerdo, sal, pimentón, ajo, orégano, tomillo y romero', false, false),
    ('Careta curada ahumada', null, 'careta-curada-ahumada', 'careta de cerdo, sal, pimentón, ajo y orégano', false, false),
    ('Papada curada adobada', null, 'papada-curada-adobada', 'papada de cerdo, pimentón, sal, ajo, orégano, laurel, romero y tomillo', false, false),
    ('Papada curada guanciale', null, 'papada-curada-guanciale', 'papada de cerdo, pimienta negra, sal, ajo, orégano, laurel, romero y tomillo', false, false),
    ('Chorizu de cocer', null, 'chorizu-de-cocer', 'magro de cerdo, tocino, pimentón, sal, ajo, orégano y tripa natural', false, false),
    ('Picadillo', null, 'picadillo', 'magro de cerdo, tocino, pimentón, sal, ajo y orégano', false, true),
    ('Adobu', null, 'adobu', 'lomo de cerdo, tocino, pimentón, sal, ajo y orégano', false, true)
  ) v(n, old, slug, ing, sulf, frio)
  loop
    d := 'Ingredientes: ' || x.ing || '.' || nota || case when x.sulf then ' Contiene sulfitos.' else '' end
         || case when x.frio then ' Conservar en frío.' else ' Conservar en un lugar fresco y seco.' end;
    img := 'img/etiquetas/' || x.slug || '.jpg';
    select id into pid from public.products where not coalesce(deleted, false) and name in (x.n, coalesce(x.old, x.n)) order by id limit 1;
    if pid is null then
      insert into public.products (name, category_id, cat_ids, description, price, on_offer, offer_pct, images, visible)
      values (x.n, cat, case when cat is null then '{}' else array[cat] end, d, null, false, 0, array[img], true);
    else
      update public.products set name = x.n, description = d, visible = true,
        images = case when img = any(coalesce(images, '{}')) then images else coalesce(images, '{}') || img end
      where id = pid;
    end if;
  end loop;
end $$;
