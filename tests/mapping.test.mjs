import test from 'node:test';
import assert from 'node:assert/strict';
import { DEF, mergeProfile, toRows, fromRows, isEmpty, bestLocal, mergeBest } from '../src/lib/mapping.js';

test('Profil überlebt den Weg App -> Datenbank -> App', () => {
  const P = mergeProfile({ xp: 640, answered: 80, first: 51, topics: { inv: { n: 10, ok: 7 } }, hist: [1, 0, 1], exams: [{ g: 2 }], raceBest: 321,
    chess: { w: 2, l: 1, d: 0 }, sound: false, skin: 'crown', car: 3, theme: 'dark', ai: { day: '2026-01-02', n: 4 } });
  const rows = toRows(P);
  assert.equal(rows.progress.first_try, 51);
  assert.equal(rows.settings.ai_count, 4);
  const back = fromRows(rows.progress, rows.settings);
  for (const k of ['xp', 'answered', 'first', 'topics', 'hist', 'exams', 'raceBest', 'chess', 'sound', 'skin', 'car', 'theme', 'ai']) assert.deepEqual(back[k], P[k], k);
});

test('altes lokales Profil: "pro" wird nie übernommen', () => {
  const P = mergeProfile({ xp: 100, pro: true, proSince: 5 });
  assert.equal('pro' in P, false);
  assert.equal('pro' in toRows(P).progress, false);
  assert.equal('pro' in toRows(P).settings, false);
});

test('ungültige Daten werden bereinigt', () => {
  const P = mergeProfile({ xp: -50, answered: 'x', first: 99, skin: 'hacker', theme: 'neon', car: 99, chess: 'no', topics: [], hist: 'a' });
  assert.equal(P.xp, 0); assert.equal(P.answered, 0); assert.equal(P.first, 0);
  assert.equal(P.skin, 'none'); assert.equal(P.theme, 'auto'); assert.equal(P.car, 4);
  assert.deepEqual(P.topics, {}); assert.deepEqual(P.hist, []);
  assert.deepEqual(mergeProfile(null), DEF());
});

test('isEmpty / bestLocal', () => {
  assert.equal(isEmpty(DEF()), true);
  assert.equal(isEmpty(mergeProfile({ xp: 5 })), false);
  const best = bestLocal([{ name: 'a', profile: DEF() }, { name: 'b', profile: mergeProfile({ xp: 50, answered: 4 }) }, { name: 'c', profile: mergeProfile({ xp: 300, answered: 20 }) }]);
  assert.equal(best.name, 'c');
  assert.equal(bestLocal([{ profile: DEF() }]), null);
});

test('mergeBest verliert nichts', () => {
  const a = mergeProfile({ xp: 100, answered: 10, raceBest: 50, chess: { w: 3, l: 0, d: 0 } });
  const b = mergeProfile({ xp: 400, answered: 30, raceBest: 20, chess: { w: 1, l: 2, d: 0 } });
  const m = mergeBest(a, b);
  assert.equal(m.xp, 400); assert.equal(m.raceBest, 50); assert.equal(m.chess.w, 3); assert.equal(m.chess.l, 2);
});

test('toRows hält die Grenzen der Datenbank ein', () => {
  const rows = toRows(mergeProfile({ xp: 5e9, hist: Array(500).fill(1), exams: Array(99).fill({}) }));
  assert.equal(rows.progress.xp, 1e7);
  assert.equal(rows.progress.hist.length, 200);
  assert.equal(rows.progress.exams.length, 50);
});
