-- Tests für Row Level Security, Rollenschutz, Admin-Funktionen und Code-Sperre.
-- Jede Prüfung gibt "PASS ..." aus; ein Fehler bricht mit "FAIL ..." ab.

create schema t;
grant usage on schema t to anon, authenticated, service_role;

create function t.ok(cond boolean, name text) returns void language plpgsql as $$
begin
  if cond is not true then raise exception 'FAIL %', name; end if;
  raise notice 'PASS %', name;
end $$;
grant execute on function t.ok(boolean, text) to anon, authenticated, service_role;

-- Führt SQL als bestimmter Rolle/Nutzer aus und meldet, ob es einen Fehler gab.
create function t.fails(sql text) returns boolean language plpgsql as $$
begin
  execute sql;
  return false;
exception when others then
  return true;
end $$;
grant execute on function t.fails(text) to anon, authenticated, service_role;

create function t.login(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', coalesce(uid::text, ''), false);
end $$;

-- Testnutzer
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'alice@example.com'),
  ('00000000-0000-0000-0000-00000000000b', 'bob@example.com'),
  ('00000000-0000-0000-0000-00000000000c', 'root@example.com');

select t.ok((select count(*) from public.profiles) = 3, 'Trigger legt Profile an');
select t.ok((select count(*) from public.progress) = 3 and (select count(*) from public.settings) = 3, 'Trigger legt Fortschritt und Einstellungen an');
select t.ok((select display_name from public.profiles where email = 'alice@example.com') = 'alice', 'Anzeigename aus E-Mail');
select t.ok((select role from public.profiles where email = 'alice@example.com') = 'user', 'neue Konten sind user');
select t.ok((select plan from public.profiles where email = 'alice@example.com') = 'free', 'neue Konten sind free');

-- root wird über den service_role-Weg zum Admin (so wie die Edge Function es tut)
set role service_role;
select public.grant_admin('00000000-0000-0000-0000-00000000000c');
reset role;
select t.ok((select role from public.profiles where email = 'root@example.com') = 'admin', 'grant_admin setzt Admin');
select t.ok((select plan from public.profiles where email = 'root@example.com') = 'pro', 'grant_admin setzt Pro');

------------------------------------------------------------------------------
-- anon: gar nichts
------------------------------------------------------------------------------
set role anon;
select t.ok(t.fails('select * from public.profiles'), 'anon darf profiles nicht lesen');
select t.ok(t.fails('select * from public.progress'), 'anon darf progress nicht lesen');
select t.ok(t.fails('select * from public.custom_questions'), 'anon darf Aufgaben nicht lesen');
select t.ok(t.fails('select public.admin_stats()'), 'anon darf admin_stats nicht aufrufen');
select t.ok(t.fails($$select public.grant_admin('00000000-0000-0000-0000-00000000000a')$$), 'anon darf grant_admin nicht aufrufen');
reset role;

------------------------------------------------------------------------------
-- Alice (normaler Nutzer)
------------------------------------------------------------------------------
select t.login('00000000-0000-0000-0000-00000000000a');
set role authenticated;

select t.ok((select count(*) from public.profiles) = 1, 'Alice sieht nur ihr Profil');
select t.ok((select email from public.profiles) = 'alice@example.com', 'Alice sieht ihr eigenes Profil');
select t.ok((select count(*) from public.progress) = 1, 'Alice sieht nur ihren Fortschritt');
select t.ok((select count(*) from public.settings) = 1, 'Alice sieht nur ihre Einstellungen');
select t.ok((select count(*) from public.progress where user_id = '00000000-0000-0000-0000-00000000000b') = 0, 'Alice sieht Bobs Fortschritt nicht');

-- Rolle / Plan / Sperre selbst ändern: muss scheitern
select t.ok(t.fails($$update public.profiles set role = 'admin' where id = auth.uid()$$), 'Alice kann role nicht ändern');
select t.ok(t.fails($$update public.profiles set plan = 'pro' where id = auth.uid()$$), 'Alice kann plan nicht ändern');
select t.ok(t.fails($$update public.profiles set banned = false where id = auth.uid()$$), 'Alice kann banned nicht ändern');
select t.ok(t.fails($$update public.profiles set email = 'x@y.z' where id = auth.uid()$$), 'Alice kann E-Mail im Profil nicht ändern');
select t.ok(t.fails($$insert into public.profiles (id, email, role) values (gen_random_uuid(), 'neu@x.de', 'admin')$$), 'Alice kann keine Profile anlegen');
select t.ok(t.fails($$delete from public.profiles where id = auth.uid()$$), 'Alice kann ihr Profil nicht direkt löschen');
select t.ok(t.fails($$select public.admin_set_role(auth.uid(), 'admin')$$), 'Alice kann sich per RPC nicht zum Admin machen');
select t.ok(t.fails($$select public.admin_set_plan(auth.uid(), 'pro')$$), 'Alice kann sich per RPC kein Pro geben');
select t.ok(t.fails($$select public.grant_admin(auth.uid())$$), 'Alice kann grant_admin nicht aufrufen');
select t.ok(t.fails($$select * from public.admin_list_users()$$), 'Alice kann Nutzerliste nicht abrufen');
select t.ok(t.fails($$select public.admin_stats()$$), 'Alice kann Statistik nicht abrufen');
select t.ok(t.fails($$select public.code_register_fail('x', 5, '15 minutes', '10 minutes')$$), 'Alice kann Code-Sperre nicht manipulieren');
select t.ok(t.fails($$select * from public.code_attempts$$), 'Alice kann code_attempts nicht lesen');
select t.ok(t.fails($$select * from public.admin_log$$) or (select count(*) from public.admin_log) = 0, 'Alice sieht kein Admin-Protokoll');

-- Eigener Name ist änderbar
update public.profiles set display_name = 'Alice A.' where id = auth.uid();
select t.ok((select display_name from public.profiles) = 'Alice A.', 'Alice kann ihren Anzeigenamen ändern');
select t.ok(t.fails($$update public.profiles set display_name = repeat('x', 41) where id = auth.uid()$$), 'Anzeigename max. 40 Zeichen');

-- Eigener Fortschritt: Speichern ok
update public.progress set xp = 120, answered = 10, first_try = 7, topics = '{"inv":{"n":10,"ok":7}}' where user_id = auth.uid();
select t.ok((select xp from public.progress) = 120, 'Alice kann ihren Fortschritt speichern');
update public.settings set theme = 'dark', skin = 'crown' where user_id = auth.uid();
select t.ok((select theme from public.settings) = 'dark', 'Alice kann Einstellungen speichern');
-- fremden Fortschritt ändern: 0 Zeilen
update public.progress set xp = 99999 where user_id = '00000000-0000-0000-0000-00000000000b';
reset role;
select t.ok((select xp from public.progress where user_id = '00000000-0000-0000-0000-00000000000b') = 0, 'Alice kann Bobs Fortschritt nicht ändern');
select t.login('00000000-0000-0000-0000-00000000000a');
set role authenticated;
select t.ok(t.fails($$insert into public.progress (user_id) values ('00000000-0000-0000-0000-00000000000b')$$), 'Alice kann keinen Fortschritt für Bob anlegen');
select t.ok(t.fails($$update public.progress set user_id = '00000000-0000-0000-0000-00000000000b' where user_id = auth.uid()$$), 'Alice kann Zeile nicht auf Bob umhängen');
select t.ok(t.fails($$update public.progress set xp = -5$$), 'Ungültige Werte werden abgewiesen');
select t.ok(t.fails($$update public.settings set skin = 'hacker' where user_id = auth.uid()$$), 'Ungültiger Skin wird abgewiesen');

-- Aufgaben: lesen ja, schreiben nein
select t.ok(t.fails($$insert into public.custom_questions (topic, difficulty, question, options, correct) values ('inv', 1, 'Test?', '["a","b","c"]', 0)$$), 'Alice kann keine Aufgaben anlegen');
select t.ok((select count(*) from public.custom_questions) = 0, 'Alice liest Aufgaben (aktuell keine)');
reset role;

------------------------------------------------------------------------------
-- Admin (root)
------------------------------------------------------------------------------
select t.login('00000000-0000-0000-0000-00000000000c');
set role authenticated;
select t.ok((select count(*) from public.profiles) = 3, 'Admin sieht alle Profile');
select t.ok((select count(*) from public.progress) = 3, 'Admin sieht allen Fortschritt');
select t.ok((select count(*) from public.admin_list_users()) = 3, 'Admin-Nutzerliste');
select t.ok((select count(*) from public.admin_list_users('alice')) = 1, 'Admin-Suche');
select t.ok((select (public.admin_stats() ->> 'users')::int) = 3, 'Statistik: Nutzerzahl');
select t.ok((select (public.admin_stats() ->> 'xp_total')::int) = 120, 'Statistik: XP-Summe');
select t.ok((select (public.admin_stats() -> 'topics' -> 'inv' ->> 'n')::int) = 10, 'Statistik: Themenübersicht');

select public.admin_set_plan('00000000-0000-0000-0000-00000000000b', 'pro');
select t.ok((select plan from public.profiles where id = '00000000-0000-0000-0000-00000000000b') = 'pro', 'Admin kann Tarif setzen');
select public.admin_set_banned('00000000-0000-0000-0000-00000000000b', true);
select t.ok((select banned from public.profiles where id = '00000000-0000-0000-0000-00000000000b'), 'Admin kann Konto sperren');
select public.admin_reset_progress('00000000-0000-0000-0000-00000000000a');
select t.ok((select xp from public.progress where user_id = '00000000-0000-0000-0000-00000000000a') = 0, 'Admin kann Fortschritt zurücksetzen');
select t.ok(t.fails($$select public.admin_set_banned(auth.uid(), true)$$), 'Admin kann sich nicht selbst sperren');
select t.ok(t.fails($$select public.admin_set_role(auth.uid(), 'user')$$), 'Admin kann eigene Rolle nicht ändern');
select t.ok(t.fails($$select public.admin_set_plan(auth.uid(), 'gold')$$), 'Ungültiger Tarif abgewiesen');
select t.ok(t.fails($$select public.delete_own_account()$$), 'Letzter Admin kann sich nicht löschen');
select t.ok(t.fails($$update public.profiles set role = 'user' where id = auth.uid()$$), 'Auch Admin ändert role nur über RPC');

-- Aufgaben verwalten
insert into public.custom_questions (topic, difficulty, question, options, correct, created_by)
  values ('inv', 2, 'Was bedeutet AfA?', '["Absetzung für Abnutzung","Anschaffung für Anlagen","Abschreibung für Ausgaben"]', 0, auth.uid());
select t.ok((select count(*) from public.custom_questions) = 1, 'Admin kann Aufgabe anlegen');
select t.ok(t.fails($$insert into public.custom_questions (topic, difficulty, question, options, correct) values ('inv', 1, 'Zwei Optionen?', '["a","b"]', 0)$$), 'Aufgabe braucht genau 3 Antworten');
select t.ok(t.fails($$insert into public.custom_questions (topic, difficulty, question, options, correct) values ('inv', 1, 'Vier Optionen?', '["a","b","c","d"]', 0)$$), 'Aufgabe mit 4 Antworten abgewiesen');
select t.ok(t.fails($$insert into public.custom_questions (topic, difficulty, question, options, correct) values ('skonto', 1, 'Frage Skonto?', '["a","b","c"]', 0)$$), 'Unbekanntes Thema abgewiesen');
select t.ok((select count(*) from public.admin_log) >= 4, 'Admin-Aktionen werden protokolliert');
reset role;

------------------------------------------------------------------------------
-- Aufgaben sehen normale Nutzer, aber nur aktive
------------------------------------------------------------------------------
insert into public.custom_questions (topic, difficulty, question, options, correct, active)
  values ('kz', 1, 'Inaktive Frage?', '["a","b","c"]', 1, false);
select t.login('00000000-0000-0000-0000-00000000000a');
set role authenticated;
select t.ok((select count(*) from public.custom_questions) = 1, 'Alice sieht nur aktive Aufgaben');
select t.ok(t.fails($$delete from public.custom_questions$$) or (select count(*) from public.custom_questions) = 1, 'Alice kann Aufgaben nicht löschen');
reset role;

------------------------------------------------------------------------------
-- Gesperrter Nutzer (Bob)
------------------------------------------------------------------------------
select t.login('00000000-0000-0000-0000-00000000000b');
set role authenticated;
select t.ok(t.fails($$update public.progress set xp = 50 where user_id = auth.uid()$$) or (select xp from public.progress) = 0, 'Gesperrter Nutzer kann nicht speichern');
select t.ok((select count(*) from public.custom_questions) = 0, 'Gesperrter Nutzer sieht keine Aufgaben');
reset role;
select t.ok((select xp from public.progress where user_id = '00000000-0000-0000-0000-00000000000b') = 0, 'Gesperrter Nutzer: Fortschritt unverändert');

-- Gesperrter Admin verliert Admin-Rechte
update public.profiles set banned = true where email = 'root@example.com';
select t.login('00000000-0000-0000-0000-00000000000c');
set role authenticated;
select t.ok(t.fails($$select public.admin_stats()$$), 'Gesperrter Admin hat keine Rechte');
reset role;
update public.profiles set banned = false where email = 'root@example.com';
select t.login(null);

------------------------------------------------------------------------------
-- grant_admin: gesperrte Konten abgewiesen
------------------------------------------------------------------------------
set role service_role;
select t.ok(t.fails($$select public.grant_admin('00000000-0000-0000-0000-00000000000b')$$), 'grant_admin lehnt gesperrte Konten ab');
select t.ok(t.fails($$select public.grant_admin(gen_random_uuid())$$), 'grant_admin lehnt unbekannte Konten ab');

------------------------------------------------------------------------------
-- Code-Sperre: 5 Fehlversuche sperren
------------------------------------------------------------------------------
select t.ok((select public.code_lock_status('user:a')) is null, 'Anfangs keine Sperre');
select t.ok((select fails from public.code_register_fail('user:a', 5, '15 minutes', '10 minutes')) = 1, 'Fehlversuch 1');
select public.code_register_fail('user:a', 5, '15 minutes', '10 minutes');
select public.code_register_fail('user:a', 5, '15 minutes', '10 minutes');
select t.ok((select fails from public.code_register_fail('user:a', 5, '15 minutes', '10 minutes')) = 4, 'Fehlversuch 4');
select t.ok((select public.code_lock_status('user:a')) is null, 'Nach 4 Fehlversuchen noch nicht gesperrt');
select t.ok((select locked_until from public.code_register_fail('user:a', 5, '15 minutes', '10 minutes')) > now() + interval '9 minutes', 'Fehlversuch 5 sperrt für ~10 Minuten');
select t.ok((select public.code_lock_status('user:a')) > now() + interval '9 minutes', 'Sperre ist aktiv');
select t.ok((select public.code_lock_status('user:b')) is null, 'Sperre gilt nur für den Schlüssel');
select public.code_reset('user:a');
select t.ok((select public.code_lock_status('user:a')) is null, 'code_reset löscht die Sperre');
-- Zeitfenster: alte Fehlversuche verfallen
select public.code_register_fail('user:w', 5, '15 minutes', '10 minutes');
update public.code_attempts set window_start = now() - interval '20 minutes' where key = 'user:w';
select t.ok((select fails from public.code_register_fail('user:w', 5, '15 minutes', '10 minutes')) = 1, 'Fehlversuche verfallen nach dem Zeitfenster');
-- abgelaufene Sperre
update public.code_attempts set locked_until = now() - interval '1 minute' where key = 'user:w';
select t.ok((select public.code_lock_status('user:w')) is null, 'Abgelaufene Sperre zählt nicht mehr');
reset role;

------------------------------------------------------------------------------
-- Konto löschen entfernt alles
------------------------------------------------------------------------------
select t.login('00000000-0000-0000-0000-00000000000a');
set role authenticated;
select public.delete_own_account();
reset role;
select t.ok((select count(*) from public.profiles where email = 'alice@example.com') = 0, 'Konto löschen entfernt das Profil');
select t.ok((select count(*) from public.progress where user_id = '00000000-0000-0000-0000-00000000000a') = 0, 'Konto löschen entfernt den Fortschritt');
select t.ok((select count(*) from public.settings where user_id = '00000000-0000-0000-0000-00000000000a') = 0, 'Konto löschen entfernt die Einstellungen');
