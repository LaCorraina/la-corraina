-- Alta de «Costillas adobadas ahumadas» y «Careta curada ahumada» (Embutidos), con sus fotos.
-- Se crean OCULTOS: el precio es provisional (la tabla exige uno). Revisar en Artículos → Editar y pulsar «En tienda».
do $$
declare
  cat bigint := (select id from public.categories where name = 'Embutidos' order by id limit 1);
  nota text := ' Producto natural sin colorantes ni conservantes, elaborado con pimentón de la Vera, ajo morado de las Pedroñeras y sal ecológica. Producto sin gluten.';
  x record;
begin
  for x in select * from (values
    ('Costillas adobadas ahumadas', 'Ingredientes: costilla de cerdo, pimentón, sal, ajo, orégano y romero.', 'img/costillas-adobadas-ahumadas.jpg'),
    ('Careta curada ahumada', 'Ingredientes: careta de cerdo, sal, pimentón, ajo y orégano.', 'img/careta-curada-ahumada.jpg')
  ) v(n, d, img)
  loop
    if exists (select 1 from public.products where name = x.n and not coalesce(deleted, false)) then continue; end if;
    insert into public.products (name, category_id, cat_ids, description, price, on_offer, offer_pct, images, visible)
    values (x.n, cat, case when cat is null then '{}' else array[cat] end, x.d || nota, 8.90, false, 0, array[x.img], false);
  end loop;
end $$;
