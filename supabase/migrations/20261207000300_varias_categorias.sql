-- Un artículo puede estar en varias categorías (cat_ids). category_id queda como la principal (la primera).
alter table public.products add column if not exists cat_ids bigint[] not null default '{}';
update public.products set cat_ids = array[category_id] where category_id is not null and cardinality(cat_ids) = 0;

create or replace function public.products_sync_cat() returns trigger
language plpgsql set search_path = public as $$
begin
  -- sin repetidas, solo categorías que existen y en el orden en que se marcaron
  new.cat_ids := array(select x from (select x, min(n) n from unnest(coalesce(new.cat_ids, '{}')) with ordinality u(x, n)
                                      where exists (select 1 from categories c where c.id = x) group by x) s order by n);
  if cardinality(new.cat_ids) = 0 then
    new.category_id := null;
  elsif new.category_id is null or not (new.category_id = any(new.cat_ids)) then
    new.category_id := new.cat_ids[1];
  end if;
  return new;
end $$;
drop trigger if exists products_sync_cat on public.products;
create trigger products_sync_cat before insert or update of cat_ids, category_id on public.products
  for each row execute function public.products_sync_cat();

-- Al borrar una categoría, se quita de los artículos que la tenían
create or replace function public.categories_unlink() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update products set cat_ids = array_remove(cat_ids, old.id) where old.id = any(cat_ids);
  return old;
end $$;
drop trigger if exists categories_unlink on public.categories;
create trigger categories_unlink before delete on public.categories
  for each row execute function public.categories_unlink();
