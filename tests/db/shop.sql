-- Tests für den Shop (Spalten in settings, Schutz, Zurücksetzen). Läuft nach leaderboard.sql.
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000e1', 'shop1@example.com'),
  ('00000000-0000-0000-0000-0000000000e2', 'shop2@example.com');

select t.ok((select owned_skins = '{}' and equipped = '{}'::jsonb from public.settings where user_id = '00000000-0000-0000-0000-0000000000e1'), 'neue Konten starten ohne Skins');

select t.login('00000000-0000-0000-0000-0000000000e1');
set role authenticated;
select t.ok(not t.fails($$update public.settings set owned_skins = array['party','bow'], equipped = '{"head":"party","neck":"bow"}' where user_id = '00000000-0000-0000-0000-0000000000e1'$$), 'Nutzer darf seine Skins speichern');
select t.ok((select owned_skins = array['party','bow'] from public.settings where user_id = '00000000-0000-0000-0000-0000000000e1'), 'Skins sind gespeichert');
-- fremde Zeilen: nicht lesbar, nicht änderbar
select t.ok((select count(*) from public.settings where user_id = '00000000-0000-0000-0000-0000000000e2') = 0, 'fremde Skins sind nicht lesbar');
update public.settings set owned_skins = array['crown'] where user_id = '00000000-0000-0000-0000-0000000000e2';
reset role;
select t.ok((select owned_skins = '{}' from public.settings where user_id = '00000000-0000-0000-0000-0000000000e2'), 'fremde Skins lassen sich nicht ändern');
set role authenticated;
-- Grenzen
select t.ok(t.fails($$update public.settings set equipped = '"text"' where user_id = '00000000-0000-0000-0000-0000000000e1'$$), 'equipped muss ein Objekt sein');
select t.ok(t.fails($$update public.settings set owned_skins = (select array_agg('x' || g) from generate_series(1,100) g) where user_id = '00000000-0000-0000-0000-0000000000e1'$$), 'zu viele Skins werden abgelehnt');
select t.ok(t.fails($$update public.settings set owned_skins = array[repeat('a', 5000)] where user_id = '00000000-0000-0000-0000-0000000000e1'$$), 'zu große Einträge werden abgelehnt');
reset role;

-- Admin setzt zurück: Fortschritt und Shop
select t.login('00000000-0000-0000-0000-00000000000c'); -- root (Admin aus rls.sql)
update public.progress set xp = 500 where user_id = '00000000-0000-0000-0000-0000000000e1';
set role authenticated;
select public.admin_reset_progress('00000000-0000-0000-0000-0000000000e1');
reset role;
select t.ok((select xp = 0 from public.progress where user_id = '00000000-0000-0000-0000-0000000000e1'), 'Zurücksetzen löscht die XP');
select t.ok((select owned_skins = '{}' and equipped = '{}'::jsonb from public.settings where user_id = '00000000-0000-0000-0000-0000000000e1'), 'Zurücksetzen leert auch den Shop');
-- Normale Nutzer dürfen nicht zurücksetzen
select t.login('00000000-0000-0000-0000-0000000000e2');
set role authenticated;
select t.ok(t.fails($$select public.admin_reset_progress('00000000-0000-0000-0000-0000000000e1')$$), 'normale Nutzer dürfen nicht zurücksetzen');
reset role;
