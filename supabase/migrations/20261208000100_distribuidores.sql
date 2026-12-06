-- Perfil «distribuidor»: compra como un cliente, con un descuento propio en cada artículo.
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check check (role in ('admin','cliente','distribuidor'));

-- Descuento de cada distribuidor en cada artículo (sobre el precio final, oferta incluida)
create table if not exists public.product_dist (
  product_id bigint not null references public.products(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  pct numeric(5,2) not null default 0 check (pct >= 0 and pct < 100),
  primary key (product_id, user_id)
);
alter table public.product_dist enable row level security;
drop policy if exists "ver descuentos" on public.product_dist;
create policy "ver descuentos" on public.product_dist for select using (user_id = auth.uid() or public.is_admin());
drop policy if exists "admin descuentos" on public.product_dist;
create policy "admin descuentos" on public.product_dist for all using (public.is_admin()) with check (public.is_admin());
grant select, insert, update, delete on public.product_dist to authenticated;

-- Precio para quien compra (distribuidor: con su descuento)
create or replace function public.buyer_price(p public.products, uid uuid) returns numeric
language sql stable security definer set search_path = public as $$
  select round(final_price(p) * (1 - coalesce((
    select d.pct from product_dist d join profiles f on f.id = d.user_id
    where d.product_id = p.id and d.user_id = uid and f.role = 'distribuidor'), 0) / 100), 2);
$$;
revoke execute on function public.buyer_price(public.products, uuid) from public, anon, authenticated;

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
    insert into order_items values (oid, p.id, p.name, (it->>'qty')::int, buyer_price(p, auth.uid()));
  end loop;
  insert into order_events (order_id, actor, actor_name, to_status, detail)
    values (oid, 'cliente', coalesce(o->>'name',''), 'pendiente_pago', 'Pedido creado · ' || (o->>'pay_method')
            || case when exists (select 1 from profiles where id = auth.uid() and role = 'distribuidor') then ' · precio de distribuidor' else '' end);
  return jsonb_build_object('id', oid, 'total', sub + ship, 'guest_token', tok);
end $$;
grant execute on function public.place_order(jsonb, jsonb) to anon, authenticated;
