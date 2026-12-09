-- Alta de «Tocín saláu afumáu» y «Chorizu de vaca afumáu» (Embutidos), con sus fotos.
-- Se crean OCULTOS en la tienda: falta confirmar precio y formato. El precio puesto es provisional
-- (el del Chorizo ahumado) solo porque la tabla exige uno. Al revisarlos en Artículos → Editar, pulsar «En tienda».
-- Descuento de cada distribuidor: el mismo que tiene en el Chorizo ahumado.
do $$
declare
  cat bigint := (select id from public.categories where name = 'Embutidos' order by id limit 1);
  ref bigint := (select id from public.products where name = 'Chorizo ahumado' and not coalesce(deleted, false) order by id limit 1);
  pr numeric := coalesce((select price from public.products where id = ref), 8.90);
  nid bigint;
  x record;
begin
  for x in select * from (values
    ('Tocín saláu afumáu', 'Ingredientes: tocín de gochu, pimentón de la Vera, sal, ajo y especias.', 'img/tocin-salau-afumau.jpg'),
    ('Chorizu de vaca afumáu', '', 'img/chorizu-vaca-afumau.jpg')
  ) v(n, d, img)
  loop
    if exists (select 1 from public.products where name = x.n and not coalesce(deleted, false)) then continue; end if;
    insert into public.products (name, category_id, cat_ids, description, price, on_offer, offer_pct, images, visible)
    values (x.n, cat, case when cat is null then '{}' else array[cat] end, x.d, pr, false, 0, array[x.img], false)
    returning id into nid;
    insert into public.product_dist (product_id, user_id, pct)
      select nid, user_id, pct from public.product_dist where product_id = ref
      on conflict do nothing;
  end loop;
end $$;
