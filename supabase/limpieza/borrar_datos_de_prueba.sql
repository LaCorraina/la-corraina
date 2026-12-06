-- Borra los datos de prueba creados por 20261207000100_datos_de_prueba.sql
-- (copiar a supabase/migrations con fecha nueva y hacer «supabase db push --remote»)
delete from public.orders where notes like 'Pedido de prueba%';
delete from public.messages where thread like 'embutidoslacorrainaaller+%@gmail.com';
-- Distribuidores de prueba (20261208000300_prueba_distribuidores.sql): al borrar el usuario se borran
-- su perfil y sus descuentos; sus pedidos ya se quitan arriba por las notas «Pedido de prueba…»
delete from auth.users where email like 'embutidoslacorrainaaller+dist%@gmail.com';
