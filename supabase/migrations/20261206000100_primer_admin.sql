-- Primer administrador de La Corraina y correo de avisos
update public.profiles set role = 'admin', name = coalesce(nullif(name,''),'La Corraina') where email = 'embutidoslacorrainaaller@gmail.com';
update public.settings set admin_email = 'embutidoslacorrainaaller@gmail.com' where id = 1 and admin_email = '';
