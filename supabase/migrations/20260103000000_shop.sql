-- Shop: gekaufte Skins und was Finny gerade anhat. Coins werden nicht gespeichert, sondern aus den XP
-- und den gekauften Skins berechnet (siehe src/lib/progress.js). Die Zeilen gehören wie bisher nur dem jeweiligen Nutzer.

alter table public.settings
  add column owned_skins text[] not null default '{}'
    check (cardinality(owned_skins) <= 60 and pg_column_size(owned_skins) < 2000),
  add column equipped jsonb not null default '{}'::jsonb
    check (jsonb_typeof(equipped) = 'object' and pg_column_size(equipped) < 1000);

-- Fortschritt zurücksetzen setzt jetzt auch den Shop zurück, sonst stünden gekaufte Skins ohne Coins da.
create or replace function public.admin_reset_progress(p_user uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform public.admin_require();
  update public.progress
     set xp = 0, answered = 0, first_try = 0, race_best = 0,
         chess = '{"w":0,"l":0,"d":0}'::jsonb, topics = '{}'::jsonb, hist = '[]'::jsonb, exams = '[]'::jsonb
   where user_id = p_user;
  update public.settings
     set owned_skins = '{}', equipped = '{}'::jsonb
   where user_id = p_user;
  insert into public.admin_log (admin_id, action, target, detail)
  values (auth.uid(), 'reset_progress', p_user, '{}'::jsonb);
end;
$$;

revoke all on function public.admin_reset_progress(uuid) from public, anon, authenticated;
grant execute on function public.admin_reset_progress(uuid) to authenticated;
