-- «Formato» (description, se ve en la tarjeta: «Sobre de 100 g») y «Ficha» (info: ingredientes, conservación…)
alter table public.products add column if not exists info text not null default '';
-- Los textos de ingredientes pasan a la ficha, separados en líneas; el formato queda vacío para que lo rellene el admin
update public.products set
  info = replace(replace(replace(replace(description,
           ' Producto natural', E'\n\nProducto natural'),
           ' Producto sin gluten.', E'\nProducto sin gluten.'),
           ' Contiene sulfitos.', E'\nContiene sulfitos.'),
           ' Conservar ', E'\nConservar '),
  description = ''
where description like 'Ingredientes:%';
