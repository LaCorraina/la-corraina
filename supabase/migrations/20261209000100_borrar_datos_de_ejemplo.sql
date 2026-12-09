-- Limpieza de los datos de ejemplo (confirmada por el administrador el 9-12-2026).
-- Se mantienen: cuentas reales, sus mensajes, la configuración, las categorías y los artículos
-- introducidos a mano (Tocín saláu afumáu, Chorizu de vaca afumáu, Lote navidad) junto con los
-- 4 artículos de ejemplo que forman el Lote navidad (Compango, Salchichón, Harina de escanda, Harina de maíz).

-- Pedidos de prueba (su historial y sus líneas se borran con ellos)
delete from public.order_items where order_id in (select id from public.orders where notes like 'Pedido de prueba%');
delete from public.orders where notes like 'Pedido de prueba%';

-- Mensajes de los clientes de ejemplo
delete from public.messages where thread like 'embutidoslacorrainaaller+%@gmail.com';

-- Registro de correos enviados durante las pruebas
delete from public.mail_log;

-- Distribuidores de ejemplo (se borran también su perfil y sus descuentos)
delete from auth.users where email like 'embutidoslacorrainaaller+dist%@gmail.com';

-- Artículos de ejemplo que no forman parte del Lote navidad
delete from public.products p
where p.name in ('Chorizo ahumado','Morcilla asturiana','Lomo embuchado','Chorizo en aceite','Fabada con compango',
                 'Paté de chorizo','Lote La Corraina','Queso Afuega''l Pitu rojo','Queso Casín','Sidra natural',
                 'Sidra natural, caja de 6')
  and p.images[1] like 'img/p%.jpg'
  and not exists (select 1 from public.products l where l.components @> jsonb_build_array(jsonb_build_object('id', p.id)))
  and not exists (select 1 from public.order_items i where i.product_id = p.id);
