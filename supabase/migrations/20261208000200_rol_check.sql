-- Asegura que no queda ninguna restricción antigua de perfiles que impida el rol «distribuidor»
do $$ declare c record; begin
  for c in select conname from pg_constraint where conrelid = 'public.profiles'::regclass and contype = 'c'
           and pg_get_constraintdef(oid) ilike '%role%' and conname <> 'profiles_role_check' loop
    execute format('alter table public.profiles drop constraint %I', c.conname);
  end loop;
end $$;
