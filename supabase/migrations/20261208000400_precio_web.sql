-- Precio publicado en la web (PVP sin oferta ni descuento) de cada línea, para mostrar el descuento aplicado
alter table public.order_items add column if not exists list_price numeric(10,2);
update public.order_items i set list_price = greatest(p.price, i.unit_price) from public.products p where p.id = i.product_id and i.list_price is null;
update public.order_items set list_price = unit_price where list_price is null;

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
