-- Bestenliste: alle Angemeldeten sehen Anzeigename und Punkte der anderen, sonst nichts.
-- Die Tabellen bleiben für andere gesperrt (Row Level Security). Die Liste kommt ausschließlich über
-- die Funktion public.leaderboard(), die nur diese wenigen Felder herausgibt: nie E-Mail-Adresse, nie die Konto-ID.

-- Jeder kann für sich selbst entscheiden, ob er in der Liste steht (Standard: ja).
alter table public.profiles add column show_on_board boolean not null default true;
grant update (show_on_board) on public.profiles to authenticated;

create function public.leaderboard(p_sort text default 'xp', p_limit integer default 100)
returns table (
  rank integer, name text, xp integer, answered integer, race_best integer, chess_wins integer,
  is_me boolean, total integer
)
language plpgsql stable security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  lim integer := least(greatest(coalesce(p_limit, 100), 1), 200);
begin
  if me is null or public.is_banned() then
    raise exception 'Nicht angemeldet' using errcode = '42501';
  end if;
  if p_sort is null or p_sort not in ('xp', 'race', 'chess') then
    raise exception 'Unbekannte Sortierung' using errcode = '22023';
  end if;

  return query
  with base as (
    select
      p.id,
      -- Ohne selbst gewählten Namen (oder wenn der Name nach E-Mail aussieht) erscheint ein Fuchs-Name, nie ein Teil der Adresse.
      case
        when btrim(p.display_name) = ''
          or lower(btrim(p.display_name)) = lower(split_part(p.email, '@', 1))
          or position('@' in p.display_name) > 0
        then 'Fuchs-' || upper(substr(md5(p.id::text), 1, 4))
        else left(btrim(p.display_name), 24)
      end as nm,
      g.xp as g_xp,
      g.answered as g_answered,
      g.race_best as g_race,
      coalesce(nullif(g.chess ->> 'w', '')::integer, 0) as g_chess
    from public.profiles p
    join public.progress g on g.user_id = p.id
    where not p.banned and p.show_on_board
  ),
  scored as (
    select b.*,
      case p_sort when 'xp' then b.g_xp when 'race' then b.g_race else b.g_chess end as score
    from base b
  ),
  listed as (
    select s.*
    from scored s
    where p_sort = 'xp' or s.score > 0
  ),
  ranked as (
    select l.*,
      rank() over (order by l.score desc)::integer as rk,
      row_number() over (order by l.score desc, l.g_xp desc, l.g_answered desc, l.nm, l.id)::integer as rn,
      count(*) over ()::integer as cnt
    from listed l
  )
  select r.rk, r.nm, r.g_xp, r.g_answered, r.g_race, r.g_chess, (r.id = me), r.cnt
  from ranked r
  where r.rn <= lim or r.id = me
  order by r.rn;
end;
$$;

revoke all on function public.leaderboard(text, integer) from public, anon, authenticated;
grant execute on function public.leaderboard(text, integer) to authenticated;
