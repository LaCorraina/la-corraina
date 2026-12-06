-- Lotes: un artículo compuesto de otros artículos existentes [{ "id": 3, "qty": 2 }, ...]
alter table public.products add column if not exists components jsonb not null default '[]'::jsonb;
alter table public.products drop constraint if exists products_components_array;
alter table public.products add constraint products_components_array check (jsonb_typeof(components) = 'array');
