import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_LEVEL, PER_RANK, lvFloor, levelOf, rankOf, firstLevelOf, RANKS, perksAt,
  baseCoins, rankBonus, levelCoins, coinsEarned, SKINS, SKIN_BY_ID, SLOTS, cleanOutfit, spent, balance, canBuy,
} from '../src/lib/progress.js';

test('15 Ränge mit je 5 Leveln ergeben 75 Level', () => {
  assert.equal(RANKS.length, 15);
  assert.equal(PER_RANK, 5);
  assert.equal(MAX_LEVEL, RANKS.length * PER_RANK);
  assert.equal(rankOf(1), 1); assert.equal(rankOf(5), 1); assert.equal(rankOf(6), 2);
  assert.equal(rankOf(74), 15); assert.equal(rankOf(75), 15); assert.equal(rankOf(500), 15);
  assert.equal(firstLevelOf(3), 11);
});

test('XP-Schwellen steigen mit jedem Level und levelOf ist die Umkehrung', () => {
  assert.equal(lvFloor(1), 0);
  for (let l = 2; l <= MAX_LEVEL + 1; l++) assert.ok(lvFloor(l) > lvFloor(l - 1), `Level ${l}`);
  for (let l = 1; l <= MAX_LEVEL; l++) {
    assert.equal(levelOf(lvFloor(l)), l, `genau an der Schwelle von Level ${l}`);
    if (l > 1) assert.equal(levelOf(lvFloor(l) - 1), l - 1, `eine XP darunter ist Level ${l - 1}`);
  }
  assert.equal(levelOf(0), 1); assert.equal(levelOf(-5), 1); assert.equal(levelOf('x'), 1);
  assert.equal(levelOf(1e9), MAX_LEVEL);
});

test('Spieltempo: erster Rang schnell, Endrang weit weg', () => {
  assert.ok(lvFloor(6) <= 400, 'Rang 2 nach spätestens ~400 XP');
  assert.ok(lvFloor(2) <= 25, 'Level 2 gleich nach der ersten Aufgabe');
  assert.ok(lvFloor(MAX_LEVEL) > 30000, 'Level 75 ist ein langes Ziel');
});

test('Perks: freischalten pro Rang, nur der höchste Wert gilt', () => {
  assert.deepEqual(perksAt(1), { xp: 0, coin: 0, shield: 0, joker: 0, ai: 0, aura: 0 });
  assert.equal(perksAt(2).xp, 5);
  assert.equal(perksAt(6).shield, 1);
  assert.equal(perksAt(7).xp, 10);
  assert.equal(perksAt(8).joker, 1);
  assert.equal(perksAt(13).joker, 2);
  assert.equal(perksAt(11).shield, 2);
  assert.equal(perksAt(15).shield, 3);
  assert.equal(perksAt(15).aura, 1);
  assert.equal(perksAt(10).coin, 20); // der höhere Coin-Bonus ersetzt den kleineren
  assert.equal(perksAt(14).coin, 30);
  assert.equal(perksAt(3).ai, 2); assert.equal(perksAt(9).ai, 5);
  for (let r = 2; r <= 15; r++) for (const k of Object.keys(perksAt(1))) assert.ok(perksAt(r)[k] >= perksAt(r - 1)[k], `Perk ${k} geht bei Rang ${r} nicht verloren`);
  RANKS.forEach((r, i) => assert.ok(r.perk && r.perk.length > 10, `Rang ${i + 1} hat einen Perk-Text`));
});

test('Coins steigen mit jedem Level', () => {
  assert.equal(baseCoins(1), 0);
  for (let l = 3; l <= MAX_LEVEL; l++) assert.ok(baseCoins(l) > baseCoins(l - 1));
  assert.equal(levelCoins(1), 0);
  assert.equal(levelCoins(2), 10);
  assert.equal(levelCoins(3), 13);
  assert.equal(levelCoins(76), 0);
  // Rang-Aufstieg gibt die Prämie dazu
  assert.equal(levelCoins(6), baseCoins(6) + rankBonus(2));
  assert.ok(levelCoins(6) > levelCoins(5));
  // Perk-Bonus wirkt auf das Level in diesem Rang: Rang 5 (Level 21-25) +10 %
  assert.equal(levelCoins(22), Math.round(baseCoins(22) * 1.1));
  assert.equal(coinsEarned(1), 0);
  assert.equal(coinsEarned(2), 10);
  let sum = 0; for (let l = 2; l <= 30; l++) sum += levelCoins(l);
  assert.equal(coinsEarned(30), sum);
  assert.equal(coinsEarned(MAX_LEVEL), coinsEarned(999));
});

test('Shop-Katalog ist in sich stimmig', () => {
  const ids = SKINS.map((s) => s.id);
  assert.equal(new Set(ids).size, ids.length, 'IDs eindeutig');
  for (const s of SKINS) {
    assert.ok(SLOTS[s.slot], `${s.id}: Slot`);
    assert.ok(s.price > 0 && Number.isInteger(s.price), `${s.id}: Preis`);
    assert.ok(s.minRank >= 1 && s.minRank <= RANKS.length, `${s.id}: Rang`);
    assert.ok(s.name && s.desc, `${s.id}: Texte`);
  }
  for (const slot of Object.keys(SLOTS)) assert.ok(SKINS.some((s) => s.slot === slot), `Slot ${slot} hat Skins`);
  assert.ok(SKINS.filter((s) => s.pro).length >= 3, 'Pro-Skins vorhanden');
  // Alles zusammen ist mit einem Maximal-Konto bezahlbar, aber nicht mit einem Anfänger
  assert.ok(spent(ids) <= coinsEarned(MAX_LEVEL), 'alle Skins zusammen lassen sich bis Level 75 verdienen');
  assert.ok(Math.min(...SKINS.map((s) => s.price)) > coinsEarned(3), 'nichts ist in den ersten Minuten gleich gekauft');
  // Jeder Skin ist erreichbar: ab seinem Rang reichen die bis dahin verdienten Coins irgendwann
  for (const s of SKINS) assert.ok(coinsEarned(75) >= s.price, `${s.id} ist bezahlbar`);
});

test('Besitz und Anziehen werden bereinigt', () => {
  const r = cleanOutfit(['glasses', 'glasses', 'unbekannt', 5, 'bow'], { head: 'glasses', face: 'glasses', neck: 'bow', back: 'cape' });
  assert.deepEqual(r.owned, ['glasses', 'bow']);
  assert.deepEqual(r.equip, { head: '', face: 'glasses', neck: 'bow', back: '' }); // falscher Slot und nicht Gekauftes fliegen raus
  assert.deepEqual(cleanOutfit(null, null), { owned: [], equip: { head: '', face: '', neck: '', back: '' } });
  assert.deepEqual(cleanOutfit('x', []).owned, []);
});

test('Kaufen: Coins, Rang, Pro und Doppelkauf', () => {
  const rich = lvFloor(75);
  assert.equal(canBuy('nope', { xp: rich, owned: [], pro: true }).reason, 'unknown');
  assert.equal(canBuy('party', { xp: 0, owned: [], pro: false }).reason, 'coins');
  assert.equal(balance(0, []), 0);
  // genug Coins, aber Rang zu niedrig
  assert.equal(canBuy('wings', { xp: lvFloor(20), owned: [], pro: true }).reason, 'rank');
  assert.equal(canBuy('pcrown', { xp: rich, owned: [], pro: false }).reason, 'pro');
  assert.equal(canBuy('pcrown', { xp: rich, owned: [], pro: true }).ok, true);
  assert.equal(canBuy('party', { xp: rich, owned: ['party'], pro: false }).reason, 'owned');
  // Nach dem Kauf sinkt das Guthaben um den Preis, nie unter 0
  const xp = lvFloor(12);
  const before = balance(xp, []);
  assert.ok(before >= SKIN_BY_ID.party.price);
  assert.equal(balance(xp, ['party']), before - SKIN_BY_ID.party.price);
  assert.equal(balance(0, ['crown']), 0);
  assert.equal(canBuy('party', { xp, owned: [], pro: false }).ok, true);
});
