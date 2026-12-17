-- Finny Academy: Datenbankstruktur, Row Level Security und Hilfsfunktionen.
-- Ausführung: supabase db push (siehe README). Alles ist idempotent genug für einen frischen Supabase-Start.

------------------------------------------------------------------------------
-- Tabellen
------------------------------------------------------------------------------

create table public.profiles (
  id            uuid primary key references auth.users (id) on delete cascade,
  email         text not null,
  display_name  text not null default '' check (char_length(display_name) <= 40),
  role          text not null default 'user' check (role in ('user', 'admin')),
  plan          text not null default 'free' check (plan in ('free', 'pro')),
  banned        boolean not null default false,
  created_at    timestamptz not null default now(),
  last_seen_at  timestamptz not null default now()
);

create table public.progress (
  user_id     uuid primary key references public.profiles (id) on delete cascade,
  xp          integer not null default 0 check (xp between 0 and 10000000),
  answered    integer not null default 0 check (answered >= 0),
  first_try   integer not null default 0 check (first_try >= 0),
  race_best   integer not null default 0 check (race_best >= 0),
  chess       jsonb not null default '{"w":0,"l":0,"d":0}'::jsonb,
  topics      jsonb not null default '{}'::jsonb,
  hist        jsonb not null default '[]'::jsonb,
  exams       jsonb not null default '[]'::jsonb,
  updated_at  timestamptz not null default now(),
  check (pg_column_size(topics) < 20000 and pg_column_size(hist) < 20000 and pg_column_size(exams) < 20000)
);

create table public.settings (
  user_id     uuid primary key references public.profiles (id) on delete cascade,
  sound       boolean not null default true,
  skin        text not null default 'none' check (skin in ('none', 'cap', 'glasses', 'crown')),
  car         integer not null default 0 check (car between 0 and 4),
  theme       text not null default 'auto' check (theme in ('auto', 'light', 'dark')),
  ai_day      date,
  ai_count    integer not null default 0 check (ai_count >= 0),
  updated_at  timestamptz not null default now()
);

-- Von Admins gepflegte Zusatzaufgaben (immer genau 3 Antworten).
create table public.custom_questions (
  id           uuid primary key default gen_random_uuid(),
  topic        text not null check (topic in ('inv', 'stat', 'kz', 'fin', 'dar')),
  difficulty   integer not null check (difficulty between 1 and 3),
  kind         text not null default 'wissen' check (kind in ('wissen', 'rechnen', 'fall', 'beurteilung')),
  question     text not null check (char_length(question) between 5 and 600),
  options      jsonb not null check (jsonb_typeof(options) = 'array' and jsonb_array_length(options) = 3),
  correct      integer not null check (correct between 0 and 2),
  hint         text not null default '' check (char_length(hint) <= 400),
  explanation  text not null default '' check (char_length(explanation) <= 800),
  active       boolean not null default true,
  created_by   uuid references public.profiles (id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

-- Fehlversuche beim Admin-Code. Nur die Edge Function (service_role) darf hier lesen und schreiben.
create table public.code_attempts (
  key           text primary key,
  fails         integer not null default 0,
  window_start  timestamptz not null default now(),
  locked_until  timestamptz
);

create table public.admin_log (
  id          bigint generated always as identity primary key,
  admin_id    uuid references public.profiles (id) on delete set null,
  action      text not null,
  target      uuid,
  detail      jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now()
);

create index profiles_last_seen_idx on public.profiles (last_seen_at desc);
create index custom_questions_topic_idx on public.custom_questions (topic) where active;

------------------------------------------------------------------------------
-- Hilfsfunktionen (security definer, damit Policies nicht rekursiv werden)
------------------------------------------------------------------------------

create function public.is_admin() returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce((select p.role = 'admin' and not p.banned from public.profiles p where p.id = auth.uid()), false);
$$;

create function public.is_banned() returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce((select p.banned from public.profiles p where p.id = auth.uid()), false);
$$;

create function public.touch_updated_at() returns trigger
language plpgsql set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger progress_touch before update on public.progress
  for each row execute function public.touch_updated_at();
create trigger settings_touch before update on public.settings
  for each row execute function public.touch_updated_at();
create trigger custom_questions_touch before update on public.custom_questions
  for each row execute function public.touch_updated_at();

-- Legt für jede neue Anmeldung Profil, Fortschritt und Einstellungen an.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, email, display_name)
  values (new.id, coalesce(new.email, ''), left(split_part(coalesce(new.email, ''), '@', 1), 40));
  insert into public.progress (user_id) values (new.id);
  insert into public.settings (user_id) values (new.id);
  return new;
end;
$$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- E-Mail-Adresse im Profil aktuell halten.
create function public.sync_user_email() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  update public.profiles set email = coalesce(new.email, '') where id = new.id;
  return new;
end;
$$;

create trigger on_auth_user_email_changed after update of email on auth.users
  for each row when (old.email is distinct from new.email)
  execute function public.sync_user_email();

------------------------------------------------------------------------------
-- Rechte: Standard-Grants von Supabase zuerst entziehen, dann gezielt vergeben
------------------------------------------------------------------------------

revoke all on public.profiles, public.progress, public.settings, public.custom_questions,
              public.code_attempts, public.admin_log from anon, authenticated;

-- profiles: lesen, und nur den eigenen Anzeigenamen ändern. role, plan, banned: nie direkt.
grant select on public.profiles to authenticated;
grant update (display_name) on public.profiles to authenticated;

grant select, insert, update on public.progress to authenticated;
grant select, insert, update on public.settings to authenticated;
grant select on public.custom_questions to authenticated;
grant insert, update, delete on public.custom_questions to authenticated; -- zusätzlich durch Policies auf Admins begrenzt
grant select on public.admin_log to authenticated;                         -- Policy: nur Admins

------------------------------------------------------------------------------
-- Row Level Security
------------------------------------------------------------------------------

alter table public.profiles         enable row level security;
alter table public.progress         enable row level security;
alter table public.settings         enable row level security;
alter table public.custom_questions enable row level security;
alter table public.code_attempts    enable row level security;
alter table public.admin_log        enable row level security;

-- profiles
create policy profiles_select_own on public.profiles
  for select to authenticated using (id = (select auth.uid()));
create policy profiles_select_admin on public.profiles
  for select to authenticated using (public.is_admin());
create policy profiles_update_own on public.profiles
  for update to authenticated
  using (id = (select auth.uid()) and not public.is_banned())
  with check (id = (select auth.uid()));

-- progress
create policy progress_select_own on public.progress
  for select to authenticated using (user_id = (select auth.uid()));
create policy progress_select_admin on public.progress
  for select to authenticated using (public.is_admin());
create policy progress_insert_own on public.progress
  for insert to authenticated with check (user_id = (select auth.uid()) and not public.is_banned());
create policy progress_update_own on public.progress
  for update to authenticated
  using (user_id = (select auth.uid()) and not public.is_banned())
  with check (user_id = (select auth.uid()));

-- settings
create policy settings_select_own on public.settings
  for select to authenticated using (user_id = (select auth.uid()));
create policy settings_select_admin on public.settings
  for select to authenticated using (public.is_admin());
create policy settings_insert_own on public.settings
  for insert to authenticated with check (user_id = (select auth.uid()) and not public.is_banned());
create policy settings_update_own on public.settings
  for update to authenticated
  using (user_id = (select auth.uid()) and not public.is_banned())
  with check (user_id = (select auth.uid()));

-- custom_questions: alle Angemeldeten lesen aktive Aufgaben, nur Admins schreiben
create policy questions_select on public.custom_questions
  for select to authenticated using ((active and not public.is_banned()) or public.is_admin());
create policy questions_insert_admin on public.custom_questions
  for insert to authenticated with check (public.is_admin());
create policy questions_update_admin on public.custom_questions
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy questions_delete_admin on public.custom_questions
  for delete to authenticated using (public.is_admin());

-- admin_log: nur Admins lesen; geschrieben wird ausschließlich in den Admin-Funktionen
create policy admin_log_select on public.admin_log
  for select to authenticated using (public.is_admin());

-- code_attempts: bewusst ohne Policy, damit nur service_role (umgeht RLS) zugreift.

------------------------------------------------------------------------------
-- Funktionen für angemeldete Nutzer
------------------------------------------------------------------------------

create function public.touch_seen() returns void
language sql security definer set search_path = ''
as $$
  update public.profiles set last_seen_at = now() where id = auth.uid();
$$;

-- Eigenes Konto samt allen Daten löschen.
create function public.delete_own_account() returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'nicht angemeldet' using errcode = '28000';
  end if;
  if public.is_admin() and (select count(*) from public.profiles where role = 'admin' and not banned) <= 1 then
    raise exception 'Der letzte Admin kann sein Konto nicht löschen' using errcode = '42501';
  end if;
  delete from auth.users where id = auth.uid();
end;
$$;

------------------------------------------------------------------------------
-- Admin-Funktionen (prüfen is_admin() selbst und schreiben ins Protokoll)
------------------------------------------------------------------------------

create function public.admin_require() returns void
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Nur für Admins' using errcode = '42501';
  end if;
end;
$$;

create function public.admin_list_users(p_search text default '', p_limit integer default 50, p_offset integer default 0)
returns table (
  id uuid, email text, display_name text, role text, plan text, banned boolean,
  created_at timestamptz, last_seen_at timestamptz, xp integer, answered integer, first_try integer
)
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform public.admin_require();
  return query
    select p.id, p.email, p.display_name, p.role, p.plan, p.banned, p.created_at, p.last_seen_at,
           coalesce(g.xp, 0), coalesce(g.answered, 0), coalesce(g.first_try, 0)
    from public.profiles p
    left join public.progress g on g.user_id = p.id
    where coalesce(p_search, '') = ''
       or p.email ilike '%' || replace(replace(p_search, '%', ''), '_', '') || '%'
       or p.display_name ilike '%' || replace(replace(p_search, '%', ''), '_', '') || '%'
    order by p.created_at desc
    limit least(greatest(p_limit, 1), 200) offset greatest(p_offset, 0);
end;
$$;

create function public.admin_stats() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  res jsonb;
begin
  perform public.admin_require();
  select jsonb_build_object(
    'users',       (select count(*) from public.profiles),
    'active_7d',   (select count(*) from public.profiles where last_seen_at > now() - interval '7 days'),
    'new_7d',      (select count(*) from public.profiles where created_at > now() - interval '7 days'),
    'pro',         (select count(*) from public.profiles where plan = 'pro' or role = 'admin'),
    'admins',      (select count(*) from public.profiles where role = 'admin'),
    'banned',      (select count(*) from public.profiles where banned),
    'xp_total',    (select coalesce(sum(xp), 0) from public.progress),
    'answered',    (select coalesce(sum(answered), 0) from public.progress),
    'first_try',   (select coalesce(sum(first_try), 0) from public.progress),
    'topics',      coalesce((
      select jsonb_object_agg(t.key, jsonb_build_object('n', t.n, 'ok', t.ok))
      from (
        select e.key,
               sum(coalesce((e.value ->> 'n')::int, 0)) as n,
               sum(coalesce((e.value ->> 'ok')::int, 0)) as ok
        from public.progress g, jsonb_each(g.topics) e
        group by e.key
      ) t
    ), '{}'::jsonb),
    'questions',   (select count(*) from public.custom_questions where active)
  ) into res;
  return res;
end;
$$;

create function public.admin_set_banned(p_user uuid, p_banned boolean) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform public.admin_require();
  if p_user = auth.uid() then
    raise exception 'Du kannst dich nicht selbst sperren' using errcode = '42501';
  end if;
  update public.profiles set banned = p_banned where id = p_user;
  insert into public.admin_log (admin_id, action, target, detail)
  values (auth.uid(), case when p_banned then 'ban' else 'unban' end, p_user, '{}'::jsonb);
end;
$$;

create function public.admin_set_plan(p_user uuid, p_plan text) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform public.admin_require();
  if p_plan not in ('free', 'pro') then
    raise exception 'Ungültiger Tarif' using errcode = '22023';
  end if;
  update public.profiles set plan = p_plan where id = p_user;
  insert into public.admin_log (admin_id, action, target, detail)
  values (auth.uid(), 'set_plan', p_user, jsonb_build_object('plan', p_plan));
end;
$$;

create function public.admin_set_role(p_user uuid, p_role text) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform public.admin_require();
  if p_role not in ('user', 'admin') then
    raise exception 'Ungültige Rolle' using errcode = '22023';
  end if;
  if p_user = auth.uid() then
    raise exception 'Du kannst deine eigene Rolle nicht ändern' using errcode = '42501';
  end if;
  update public.profiles set role = p_role where id = p_user;
  insert into public.admin_log (admin_id, action, target, detail)
  values (auth.uid(), 'set_role', p_user, jsonb_build_object('role', p_role));
end;
$$;

create function public.admin_reset_progress(p_user uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform public.admin_require();
  update public.progress
     set xp = 0, answered = 0, first_try = 0, race_best = 0,
         chess = '{"w":0,"l":0,"d":0}'::jsonb, topics = '{}'::jsonb, hist = '[]'::jsonb, exams = '[]'::jsonb
   where user_id = p_user;
  insert into public.admin_log (admin_id, action, target, detail)
  values (auth.uid(), 'reset_progress', p_user, '{}'::jsonb);
end;
$$;

------------------------------------------------------------------------------
-- Funktionen nur für die Edge Function (service_role): Admin-Code, Sperre, Beförderung
------------------------------------------------------------------------------

-- Liefert das Ende einer laufenden Sperre (oder null).
create function public.code_lock_status(p_key text) returns timestamptz
language sql stable security definer set search_path = ''
as $$
  select locked_until from public.code_attempts where key = p_key and locked_until > now();
$$;

-- Zählt einen Fehlversuch atomar und sperrt ab p_max Fehlversuchen im Zeitfenster.
create function public.code_register_fail(p_key text, p_max integer, p_window interval, p_lock interval)
returns table (fails integer, locked_until timestamptz)
language plpgsql security definer set search_path = ''
as $$
declare
  rec public.code_attempts;
begin
  insert into public.code_attempts as c (key, fails, window_start)
  values (p_key, 1, now())
  on conflict (key) do update
    set fails = case when c.window_start < now() - p_window then 1 else c.fails + 1 end,
        window_start = case when c.window_start < now() - p_window then now() else c.window_start end
  returning * into rec;

  if rec.fails >= p_max then
    update public.code_attempts c set locked_until = now() + p_lock, fails = 0, window_start = now()
      where c.key = p_key
      returning c.fails, c.locked_until into fails, locked_until;
    return next;
    return;
  end if;
  fails := rec.fails;
  locked_until := null;
  return next;
end;
$$;

create function public.code_reset(p_key text) returns void
language sql security definer set search_path = ''
as $$
  delete from public.code_attempts where key = p_key;
$$;

create function public.grant_admin(p_user uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  update public.profiles set role = 'admin', plan = 'pro' where id = p_user and not banned;
  if not found then
    raise exception 'Konto nicht gefunden oder gesperrt' using errcode = '42501';
  end if;
  insert into public.admin_log (admin_id, action, target, detail)
  values (p_user, 'redeem_admin_code', p_user, '{}'::jsonb);
end;
$$;

-- Funktionsrechte: Standard (PUBLIC darf alles ausführen) entziehen, dann gezielt vergeben.
revoke all on function
  public.is_admin(), public.is_banned(), public.touch_seen(), public.delete_own_account(),
  public.admin_require(), public.admin_list_users(text, integer, integer), public.admin_stats(),
  public.admin_set_banned(uuid, boolean), public.admin_set_plan(uuid, text), public.admin_set_role(uuid, text),
  public.admin_reset_progress(uuid), public.code_lock_status(text),
  public.code_register_fail(text, integer, interval, interval), public.code_reset(text), public.grant_admin(uuid)
from public, anon, authenticated;

grant execute on function public.is_admin(), public.is_banned(), public.touch_seen(), public.delete_own_account(),
  public.admin_list_users(text, integer, integer), public.admin_stats(),
  public.admin_set_banned(uuid, boolean), public.admin_set_plan(uuid, text), public.admin_set_role(uuid, text),
  public.admin_reset_progress(uuid) to authenticated;

grant execute on function public.code_lock_status(text), public.code_register_fail(text, integer, interval, interval),
  public.code_reset(text), public.grant_admin(uuid) to service_role;
