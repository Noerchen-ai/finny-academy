-- Tests für die Bestenliste (läuft nach rls.sql in derselben Testdatenbank).

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000d1', 'carla.geheim@example.com'),
  ('00000000-0000-0000-0000-0000000000d2', 'dan@example.com'),
  ('00000000-0000-0000-0000-0000000000d3', 'eva@example.com'),
  ('00000000-0000-0000-0000-0000000000d4', 'gesperrt@example.com'),
  ('00000000-0000-0000-0000-0000000000d5', 'versteckt@example.com'),
  ('00000000-0000-0000-0000-0000000000d6', 'null@example.com');

-- Konten aus rls.sql sollen die Zählungen hier nicht stören
update public.profiles set show_on_board = false where id in ('00000000-0000-0000-0000-00000000000b','00000000-0000-0000-0000-00000000000c');

-- Namen: d1 behält den Namen aus der E-Mail (also anonym), d2 wählt einen eigenen, d3 trägt eine E-Mail als Namen ein
update public.profiles set display_name = 'Dani' where id = '00000000-0000-0000-0000-0000000000d2';
update public.profiles set display_name = 'eva@irgendwo.de' where id = '00000000-0000-0000-0000-0000000000d3';
update public.progress set xp = 500, answered = 60, race_best = 30, chess = '{"w":3,"l":1,"d":0}' where user_id = '00000000-0000-0000-0000-0000000000d1';
update public.progress set xp = 900, answered = 80, race_best = 0,  chess = '{"w":0,"l":0,"d":0}' where user_id = '00000000-0000-0000-0000-0000000000d2';
update public.progress set xp = 500, answered = 40, race_best = 55, chess = '{"w":1,"l":0,"d":0}' where user_id = '00000000-0000-0000-0000-0000000000d3';
update public.progress set xp = 9999, answered = 1, race_best = 99, chess = '{"w":99,"l":0,"d":0}' where user_id = '00000000-0000-0000-0000-0000000000d4';
update public.progress set xp = 700, answered = 70 where user_id = '00000000-0000-0000-0000-0000000000d5';
update public.profiles set banned = true where id = '00000000-0000-0000-0000-0000000000d4';
update public.profiles set show_on_board = false where id = '00000000-0000-0000-0000-0000000000d5';

-- anon: darf nichts
set role anon;
select t.ok(t.fails($$select * from public.leaderboard('xp', 10)$$), 'anon darf die Bestenliste nicht abrufen');
reset role;

-- gesperrtes Konto: darf nichts
select t.login('00000000-0000-0000-0000-0000000000d4');
set role authenticated;
select t.ok(t.fails($$select * from public.leaderboard('xp', 10)$$), 'gesperrtes Konto darf die Bestenliste nicht abrufen');
reset role;

-- Ein normaler Nutzer (d1)
select t.login('00000000-0000-0000-0000-0000000000d1');
set role authenticated;

select t.ok(not t.fails($$select * from public.leaderboard('xp', 10)$$), 'angemeldeter Nutzer kann die Bestenliste abrufen');
select t.ok(t.fails($$select * from public.leaderboard('hacker', 10)$$), 'unbekannte Sortierung wird abgelehnt');
select t.ok(t.fails($$select * from public.leaderboard(null, 10)$$), 'leere Sortierung wird abgelehnt');

select t.ok((select string_agg(name, ',' order by rank, name) from public.leaderboard('xp', 100) where xp >= 500) is not null, 'Liste liefert Zeilen');
select t.ok((select name from public.leaderboard('xp', 100) order by rank, name limit 1) = 'Dani', 'Platz 1 nach XP ist Dani (900)');
select t.ok((select count(*) from public.leaderboard('xp', 100) where xp = 9999) = 0, 'gesperrte Konten stehen nicht in der Liste');
select t.ok((select count(*) from public.leaderboard('xp', 100) where xp = 700) = 0, 'wer sich ausgeblendet hat, steht nicht in der Liste');
select t.ok((select count(*) from public.leaderboard('xp', 100) where name ilike '%geheim%' or name ilike '%@%' or name ilike '%carla%') = 0, 'keine E-Mail-Bestandteile in den Namen');
select t.ok((select count(*) from public.leaderboard('xp', 100) where name like 'Fuchs-____') = 3, 'ohne eigenen Namen (oder mit E-Mail als Namen) erscheint ein Fuchs-Name (carla, eva, null)');
select t.ok((select name from public.leaderboard('xp', 100) where is_me) like 'Fuchs-%', 'eigene Zeile ist markiert');
select t.ok((select count(*) from public.leaderboard('xp', 100) where is_me) = 1, 'genau eine eigene Zeile');

-- Gleichstand: d1 und d3 haben je 500 XP und teilen sich Platz 2
select t.ok((select count(distinct rank) from public.leaderboard('xp', 100) where xp = 500) = 1, 'Gleichstand teilt sich den Platz');
select t.ok((select min(rank) from public.leaderboard('xp', 100) where xp = 500) = 2, 'nach Platz 1 folgt Platz 2 (500 XP)');

-- Rennspiel: nur wer einen Rekord hat; eva (55) vor carla (30)
select t.ok((select string_agg(name, ',' order by rank) from public.leaderboard('race', 100) where race_best > 0) like 'Fuchs-%,Fuchs-%', 'Rennliste zeigt nur Spieler mit Rekord');
select t.ok((select race_best from public.leaderboard('race', 100) order by rank limit 1) = 55, 'Rennliste: Bester Rekord steht oben');
select t.ok((select count(*) from public.leaderboard('race', 100)) = 2, 'Rennliste: nur 2 (d1, d3), nicht gesperrt/ausgeblendet/ohne Rekord');

-- Schach: d1 (3 Siege) vor d3 (1 Sieg)
select t.ok((select chess_wins from public.leaderboard('chess', 100) order by rank limit 1) = 3, 'Schachliste: meiste Siege oben');
select t.ok((select count(*) from public.leaderboard('chess', 100)) = 2, 'Schachliste: nur Spieler mit Siegen');

-- Limit: eigene Zeile bleibt auch dann sichtbar, wenn sie hinter dem Limit liegt
select t.ok((select count(*) from public.leaderboard('xp', 1) where is_me) = 1, 'eigene Zeile bleibt trotz Limit enthalten');
select t.ok((select count(*) from public.leaderboard('xp', 1)) = 2, 'Limit 1 liefert Platz 1 plus die eigene Zeile');
select t.ok((select total from public.leaderboard('xp', 1) limit 1) = 4, 'Gesamtzahl wird mitgeliefert');

-- Nichts anderes ist offen: andere Konten bleiben gesperrt
select t.ok((select count(*) from public.progress) = 1, 'RLS: Nutzer sieht weiter nur den eigenen Fortschritt');
select t.ok((select count(*) from public.profiles) = 1, 'RLS: Nutzer sieht weiter nur das eigene Profil');

-- Eigenen Eintrag ausblenden / einblenden
select t.ok(not t.fails($$update public.profiles set show_on_board = false where id = '00000000-0000-0000-0000-0000000000d1'$$), 'Nutzer darf sich selbst ausblenden');
select t.ok((select count(*) from public.leaderboard('xp', 100) where is_me) = 0, 'ausgeblendet: nicht mehr in der Liste');
update public.profiles set show_on_board = true where id = '00000000-0000-0000-0000-0000000000d1';
select t.ok((select count(*) from public.leaderboard('xp', 100) where is_me) = 1, 'wieder eingeblendet: in der Liste');

-- Fremde Einstellung ändern geht nicht; Rolle bleibt geschützt
update public.profiles set show_on_board = false where id = '00000000-0000-0000-0000-0000000000d2';
select t.ok((select count(*) from public.leaderboard('xp', 100) where name = 'Dani') = 1, 'fremdes show_on_board lässt sich nicht ändern');
select t.ok(t.fails($$update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-0000000000d1'$$), 'Rolle bleibt auch nach der Migration geschützt');
reset role;
