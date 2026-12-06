-- La Corraina: esquema inicial
-- Tablas, seguridad por filas (RLS), funciones y datos de partida.

create extension if not exists pgcrypto;

-- ---------- Perfiles ----------
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'cliente' check (role in ('admin','cliente')),
  name text not null default '',
  email text not null default '',
  phone text default '',
  address text default '',
  cp text default '',
  city text default '',
  province text default '',
  blocked boolean not null default false,
  created_at timestamptz not null default now(),
  last_seen timestamptz
);

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from profiles where id = auth.uid() and role = 'admin' and not blocked);
$$;

-- Nuevo usuario de Auth -> perfil de cliente (el rol admin solo lo pone el servidor)
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, email, name, phone, address, cp, city, province)
  values (new.id, lower(new.email),
          coalesce(new.raw_user_meta_data->>'name',''),
          coalesce(new.raw_user_meta_data->>'phone',''),
          coalesce(new.raw_user_meta_data->>'address',''),
          coalesce(new.raw_user_meta_data->>'cp',''),
          coalesce(new.raw_user_meta_data->>'city',''),
          coalesce(new.raw_user_meta_data->>'province',''))
  on conflict (id) do nothing;
  -- Los pedidos hechos antes como invitado pasan a su cuenta
  update orders set user_id = new.id where user_id is null and lower(email) = lower(new.email);
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Un cliente no puede cambiarse el rol ni desbloquearse
create or replace function public.guard_profile() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() and auth.role() <> 'service_role' then
    new.role := old.role; new.blocked := old.blocked; new.email := old.email;
  end if;
  return new;
end $$;
create trigger guard_profile before update on public.profiles
  for each row execute function public.guard_profile();

alter table public.profiles enable row level security;
create policy "perfil propio" on public.profiles for select using (id = auth.uid() or public.is_admin());
create policy "editar perfil propio" on public.profiles for update using (id = auth.uid() or public.is_admin());

-- ---------- Catálogo ----------
create table public.categories (
  id bigint generated always as identity primary key,
  name text not null unique,
  description text default '',
  image_url text default '',
  position int not null default 0,
  visible boolean not null default true
);

create table public.products (
  id bigint generated always as identity primary key,
  name text not null,
  category_id bigint references public.categories(id) on delete set null,
  description text default '',
  price numeric(10,2) not null check (price > 0),
  on_offer boolean not null default false,
  offer_pct numeric(5,2) not null default 0 check (offer_pct >= 0 and offer_pct < 100),
  stock int not null default 0 check (stock >= 0),
  visible boolean not null default true,
  deleted boolean not null default false,
  images text[] not null default '{}',
  created_at timestamptz not null default now()
);

create or replace function public.final_price(p public.products) returns numeric
language sql immutable as $$
  select case when p.on_offer and p.offer_pct > 0 then round(p.price * (1 - p.offer_pct/100), 2) else p.price end;
$$;

alter table public.categories enable row level security;
alter table public.products enable row level security;
create policy "ver categorias" on public.categories for select using (visible or public.is_admin());
create policy "admin categorias" on public.categories for all using (public.is_admin()) with check (public.is_admin());
create policy "ver productos" on public.products for select using ((visible and not deleted) or public.is_admin());
create policy "admin productos" on public.products for all using (public.is_admin()) with check (public.is_admin());

-- ---------- Ajustes (una fila) ----------
create table public.settings (
  id int primary key default 1 check (id = 1),
  ship_cost numeric(10,2) not null default 5.90,
  ship_free numeric(10,2) not null default 60,
  ship_zone text not null default 'península',
  card_on boolean not null default true,
  card_text text not null default 'Visa y Mastercard. Pago seguro con verificación de tu banco.',
  bizum_on boolean not null default true,
  bizum_text text not null default 'Paga con tu móvil: tu banco te pedirá confirmar en su app.',
  pay_mode text not null default 'pruebas' check (pay_mode in ('pruebas','real')),
  contact jsonb not null default '{}'::jsonb,
  admin_email text not null default ''
);
insert into public.settings (id) values (1);
alter table public.settings enable row level security;
create policy "ver ajustes" on public.settings for select using (true);
create policy "admin ajustes" on public.settings for update using (public.is_admin()) with check (public.is_admin());

-- ---------- Pedidos ----------
create sequence public.order_no start 1050;
create table public.orders (
  id bigint primary key default nextval('public.order_no'),
  created_at timestamptz not null default now(),
  user_id uuid references auth.users(id) on delete set null,
  guest_token uuid,
  name text not null, email text not null, phone text not null,
  address text not null, cp text not null, city text not null, province text not null,
  notes text default '', nif text default '', company text default '',
  subtotal numeric(10,2) not null, ship_cost numeric(10,2) not null, total numeric(10,2) not null,
  pay_method text not null check (pay_method in ('Tarjeta','Bizum')),
  status text not null default 'pendiente_pago'
    check (status in ('pendiente_pago','pendiente_envio','enviado','entregado','incidencia','cancelado')),
  paid_at timestamptz, pay_ref text,
  carrier text default '', tracking text default '', sent_at timestamptz, eta date, delivered_at timestamptz
);
create table public.order_items (
  order_id bigint references public.orders(id) on delete cascade,
  product_id bigint references public.products(id),
  name text not null, qty int not null check (qty > 0), unit_price numeric(10,2) not null
);
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
create policy "ver pedidos" on public.orders for select using (user_id = auth.uid() or public.is_admin());
create policy "admin pedidos" on public.orders for update using (public.is_admin()) with check (public.is_admin());
create policy "ver lineas" on public.order_items for select using (
  exists(select 1 from orders o where o.id = order_id and (o.user_id = auth.uid() or public.is_admin())));

-- Crear pedido (precios y envío calculados en el servidor). Queda pendiente de pago.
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
    if q < 1 or q > p.stock then raise exception 'No hay suficiente stock de %', p.name; end if;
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
  return jsonb_build_object('id', oid, 'total', sub + ship, 'guest_token', tok);
end $$;
grant execute on function public.place_order(jsonb, jsonb) to anon, authenticated;

-- Pedidos de un invitado (por sus tokens guardados en su navegador)
create or replace function public.guest_orders(tokens uuid[]) returns setof public.orders
language sql stable security definer set search_path = public as $$
  select * from orders where guest_token = any(tokens) order by id desc;
$$;
grant execute on function public.guest_orders(uuid[]) to anon, authenticated;
create or replace function public.guest_order_items(tokens uuid[]) returns setof public.order_items
language sql stable security definer set search_path = public as $$
  select i.* from order_items i join orders o on o.id = i.order_id where o.guest_token = any(tokens);
$$;
grant execute on function public.guest_order_items(uuid[]) to anon, authenticated;

-- Confirmar cobro (solo desde el servidor de pagos): descuenta stock
create or replace function public.confirm_payment(oid bigint, ref text) returns boolean
language plpgsql security definer set search_path = public as $$
declare it record;
begin
  update orders set status = 'pendiente_envio', paid_at = now(), pay_ref = ref
    where id = oid and status = 'pendiente_pago';
  if not found then return false; end if;
  for it in select * from order_items where order_id = oid loop
    update products set stock = greatest(0, stock - it.qty) where id = it.product_id;
  end loop;
  return true;
end $$;
revoke execute on function public.confirm_payment(bigint, text) from public, anon, authenticated;

-- ---------- Mensajes ----------
create table public.messages (
  id bigint generated always as identity primary key,
  thread text not null,              -- correo del cliente
  name text not null default '',
  user_id uuid references auth.users(id) on delete set null,
  guest_token uuid,
  sender text not null check (sender in ('cliente','admin')),
  body text not null,
  read boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.messages enable row level security;
create policy "ver mensajes" on public.messages for select using (
  public.is_admin() or thread = (select email from profiles where id = auth.uid()));
create policy "marcar leidos" on public.messages for update using (
  public.is_admin() or thread = (select email from profiles where id = auth.uid()));
-- Desde la app solo se puede cambiar el estado de leído
revoke update on public.messages from anon, authenticated;
grant update (read) on public.messages to authenticated;
create or replace function public.guest_messages(tok uuid) returns setof public.messages
language sql stable security definer set search_path = public as $$
  select * from messages where thread = (select thread from messages where guest_token = tok limit 1) order by id;
$$;
grant execute on function public.guest_messages(uuid) to anon, authenticated;

-- ---------- Registro de correos ----------
create table public.mail_log (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  to_email text, subject text, ok boolean, error text
);
alter table public.mail_log enable row level security;
create policy "admin correos" on public.mail_log for select using (public.is_admin());

-- ---------- Almacenamiento de imágenes ----------
insert into storage.buckets (id, name, public) values ('media','media', true) on conflict do nothing;
create policy "media publica" on storage.objects for select using (bucket_id = 'media');
create policy "admin sube media" on storage.objects for insert with check (bucket_id = 'media' and public.is_admin());
create policy "admin cambia media" on storage.objects for update using (bucket_id = 'media' and public.is_admin());
create policy "admin borra media" on storage.objects for delete using (bucket_id = 'media' and public.is_admin());

-- ---------- Datos de partida ----------
insert into public.categories (name, description, image_url, position) values
 ('Harinas','Escanda y maíz molidos a la piedra','img/c-harinas.jpg',1),
 ('Quesos','Quesos asturianos de pequeños productores','img/c-quesos.jpg',2),
 ('Embutidos','Chorizo, morcilla y curados de la casa','img/c-embutidos.jpg',3),
 ('Conservas','Fabada, tarros y patés','img/c-conservas.jpg',4),
 ('Sidra','Sidra natural de Asturias','img/c-sidra.jpg',5),
 ('Otros','Lotes de regalo y más','img/c-otros.jpg',6);

insert into public.products (name, category_id, description, price, on_offer, offer_pct, stock, images)
select x.n, c.id, x.d, x.p, x.o, x.pct, x.s, array[x.img] from (values
 ('Chorizo ahumado','Embutidos','Ristra 500 g',8.90,false,0,42,'img/p1.jpg'),
 ('Morcilla asturiana','Embutidos','Ristra 400 g',6.50,false,0,35,'img/p2.jpg'),
 ('Compango para fabada','Embutidos','Chorizo, morcilla y panceta',12.90,false,0,18,'img/p3.jpg'),
 ('Salchichón curado','Embutidos','Pieza 450 g',9.80,false,0,6,'img/p4.jpg'),
 ('Lomo embuchado','Embutidos','Media pieza 600 g',19.50,false,0,9,'img/p5.jpg'),
 ('Chorizo en aceite','Conservas','Tarro 350 g',7.40,true,20,28,'img/p6.jpg'),
 ('Fabada con compango','Conservas','Lata 860 g',6.95,false,0,54,'img/p7.jpg'),
 ('Paté de chorizo','Conservas','Lata 120 g',3.20,false,0,4,'img/p8.jpg'),
 ('Lote La Corraina','Otros','Caja de madera, 5 productos',44.00,true,15,11,'img/p9.jpg'),
 ('Harina de escanda','Harinas','Paquete 1 kg',4.50,false,0,30,'img/p10.jpg'),
 ('Harina de maíz para borona','Harinas','Paquete 1 kg',2.90,false,0,25,'img/p11.jpg'),
 ('Queso Afuega''l Pitu rojo','Quesos','Pieza 400 g',9.50,false,0,14,'img/p12.jpg'),
 ('Queso Casín','Quesos','Pieza 500 g',14.80,true,10,8,'img/p13.jpg'),
 ('Sidra natural','Sidra','Botella 70 cl',3.20,false,0,60,'img/p14.jpg'),
 ('Sidra natural, caja de 6','Sidra','6 botellas de 70 cl',18.00,false,0,20,'img/p15.jpg')
) as x(n,cat,d,p,o,pct,s,img) join public.categories c on c.name = x.cat;

-- ---------- Permisos de la API (la seguridad fina la ponen las políticas RLS) ----------
grant usage on schema public to anon, authenticated;
grant select on public.categories, public.products, public.settings to anon, authenticated;
grant insert, update, delete on public.categories, public.products to authenticated;
grant update on public.settings to authenticated;
grant select, update on public.profiles to authenticated;
grant select, update on public.orders to authenticated;
grant select on public.order_items to authenticated;
grant select on public.messages to authenticated;
grant select on public.mail_log to authenticated;
grant usage on all sequences in schema public to authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;
