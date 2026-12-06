-- Separar web y redes sociales: si en «web» había un perfil de red social, se pasa a su campo
update public.settings set contact = contact - 'web' || jsonb_build_object(
  case when contact->>'web' ~* 'instagram\.com' then 'ig' when contact->>'web' ~* 'facebook\.com|fb\.com' then 'fb'
       when contact->>'web' ~* 'tiktok\.com' then 'tt' when contact->>'web' ~* 'youtube\.com|youtu\.be' then 'yt' else 'xx' end,
  contact->>'web')
where id = 1 and coalesce(contact->>'web','') ~* '(instagram|facebook|fb|tiktok|youtube|twitter)\.com|youtu\.be|//x\.com';
