// Level, Ränge, Perks, Coins und Shop. Reine Funktionen ohne Browserbezug (tests/progress.test.mjs).
//
// Alles hier wird aus dem Fortschritt (XP) und der Liste gekaufter Skins ABGELEITET. Es gibt keinen gespeicherten
// Coin-Stand, der auseinanderlaufen oder doppelt gebucht werden könnte:
//   Coins verdient = Summe der Level-Up-Belohnungen und Rang-Prämien bis zum aktuellen Level
//   Coins übrig    = Coins verdient − Preise aller gekauften Skins

export const MAX_LEVEL = 75;
export const PER_RANK = 5; // so viele Level gehören zu einem Rang

/** XP, die man für ein Level braucht (Level 1 = 0 XP). */
export const lvFloor = (l) => (l <= 1 ? 0 : Math.round(20 * Math.pow(Math.min(l, MAX_LEVEL + 1) - 1, 1.8)));

/** Level zu einer XP-Zahl, höchstens MAX_LEVEL. */
export function levelOf(xp) {
  const x = Math.max(0, Number(xp) || 0);
  let l = Math.min(MAX_LEVEL, Math.floor(Math.pow(x / 20, 1 / 1.8)) + 1);
  while (l < MAX_LEVEL && x >= lvFloor(l + 1)) l++;
  while (l > 1 && x < lvFloor(l)) l--;
  return l;
}

export const rankOf = (level) => Math.min(RANKS.length, Math.floor((Math.max(1, level) - 1) / PER_RANK) + 1);
export const firstLevelOf = (rank) => (rank - 1) * PER_RANK + 1;
export const lastLevelOf = (rank) => rank * PER_RANK;

/* ------------------------------ Ränge und Perks ------------------------------ */
// eff: Wirkung des Perks. xp/coin = Prozent, shield/joker = Anzahl pro Training, ai = zusätzliche KI-Fragen am Tag,
// aura = Finny leuchtet. Gleiche Perks überschreiben sich: es gilt immer der höchste freigeschaltete Wert.
export const RANKS = [
  { name: 'Praktikant', info: 'Du lernst die Grundbegriffe kennen.', perk: 'Der Shop ist offen: Die ersten Skins für Finny warten auf dich.', eff: {} },
  { name: 'Azubi', info: 'Die ersten Rechnungen sitzen.', perk: '+5 % XP bei allem, was du spielst und löst.', eff: { xp: 5 } },
  { name: 'Sachbearbeiter', info: 'Investitionsarten und Finanzierungsformen kennst du.', perk: '2 zusätzliche KI-Fragen an Finny pro Tag.', eff: { ai: 2 } },
  { name: 'Buchhalter', info: 'Du erkennst Kosten, Zinsen und Abschreibungen sicher.', perk: 'Neue Skins im Shop: Krawatte und Zylinder.', eff: {} },
  { name: 'Kalkulator', info: 'Kostenvergleich und Gewinnvergleich gelingen dir.', perk: '+10 % Coins bei jedem Level-Up.', eff: { coin: 10 } },
  { name: 'Controller', info: 'Rentabilität und Amortisation sind kein Problem mehr.', perk: 'Serien-Schutz: Ein Fehler pro Training unterbricht deine Serie nicht.', eff: { shield: 1 } },
  { name: 'Abteilungsleiter', info: 'Du beurteilst Bilanzkennzahlen mit Richtwerten.', perk: '+10 % XP auf alles, was du löst und spielst (statt +5 %).', eff: { xp: 10 } },
  { name: 'Prokurist', info: 'Tilgungspläne und Disagio rechnest du im Schlaf.', perk: 'Joker: Einmal pro Training blendest du eine falsche Antwort aus.', eff: { joker: 1 } },
  { name: 'Geschäftsführer', info: 'Du triffst begründete Entscheidungen.', perk: '5 zusätzliche KI-Fragen pro Tag und die Chef-Skins im Shop.', eff: { ai: 5 } },
  { name: 'Vorstand', info: 'Du behältst Zahlen und Zusammenhänge im Blick.', perk: '+20 % Coins bei jedem Level-Up.', eff: { coin: 20 } },
  { name: 'Aufsichtsrat', info: 'Du prüfst auch die Rechnungen der anderen.', perk: 'Serien-Schutz verdoppelt: Zwei Fehler pro Training.', eff: { shield: 2 } },
  { name: 'Wirtschaftsweiser', info: 'Du erklärst anderen, warum etwas stimmt.', perk: '+15 % XP auf alles, was du löst und spielst.', eff: { xp: 15 } },
  { name: 'Börsenfuchs', info: 'Kurse, Kosten, Kalkulation: nichts überrascht dich mehr.', perk: 'Doppelter Joker: Zwei pro Training.', eff: { joker: 2 } },
  { name: 'Fuchs des Jahres', info: 'Die Klassenarbeit kann kommen.', perk: '+30 % Coins bei jedem Level-Up und die legendären Skins im Shop.', eff: { coin: 30 } },
  { name: 'Fuchs des Jahrhunderts', info: 'Höchster Rang. Du bist eine Legende.', perk: '+20 % XP, dreifacher Serien-Schutz und goldene Aura um Finny.', eff: { xp: 20, shield: 3, aura: 1 } },
];

/** Alle Perks, die man auf diesem Rang hat (aus allen Rängen bis dahin, höchster Wert gewinnt). */
export function perksAt(rank) {
  const out = { xp: 0, coin: 0, shield: 0, joker: 0, ai: 0, aura: 0 };
  RANKS.slice(0, Math.max(0, Math.min(rank, RANKS.length))).forEach((r) => {
    for (const k of Object.keys(r.eff)) out[k] = Math.max(out[k], r.eff[k]);
  });
  return out;
}

/* ------------------------------ Coins ------------------------------ */
/** Grundbelohnung für das Erreichen eines Levels: steigt mit jedem Level. */
export const baseCoins = (level) => (level < 2 ? 0 : 10 + 3 * (level - 2));
/** Prämie fürs Erreichen eines neuen Rangs (zusätzlich zur Level-Belohnung). */
export const rankBonus = (rank) => (rank < 2 ? 0 : 40 * (rank - 1));

/** Coins für genau dieses Level (mit Perk des Rangs, in dem man das Level erreicht, und Rang-Prämie). */
export function levelCoins(level) {
  if (level < 2 || level > MAX_LEVEL) return 0;
  const r = rankOf(level), boost = perksAt(r).coin;
  const bonus = (level - 1) % PER_RANK === 0 ? rankBonus(r) : 0;
  return Math.round(baseCoins(level) * (1 + boost / 100)) + bonus;
}
/** Summe aller Coins, die man bis zu diesem Level bekommen hat. */
export function coinsEarned(level) {
  let s = 0;
  for (let l = 2; l <= Math.min(level, MAX_LEVEL); l++) s += levelCoins(l);
  return s;
}

/* ------------------------------ Skins und Shop ------------------------------ */
export const SLOTS = { head: 'Kopf', face: 'Gesicht', neck: 'Hals', back: 'Rücken' };
// minRank: ab diesem Rang kaufbar. pro: nur für Pro-Nutzer kaufbar. Die Zeichnungen stehen als <g id="sk-ID"> in index.html.
export const SKINS = [
  { id: 'party', slot: 'head', name: 'Partyhut', price: 90, minRank: 1, desc: 'Für jede gelöste Aufgabe ein kleines Fest.' },
  { id: 'tophat', slot: 'head', name: 'Zylinder', price: 220, minRank: 4, desc: 'Seriös, schwarz und sehr gut für die Bilanz.' },
  { id: 'wizard', slot: 'head', name: 'Zauberhut', price: 520, minRank: 6, desc: 'Aus Zinsen werden Zinseszinsen. Magie!' },
  { id: 'crown', slot: 'head', name: 'Krone', price: 900, minRank: 9, desc: 'Nur für Chefs.' },
  { id: 'laurel', slot: 'head', name: 'Lorbeerkranz', price: 1800, minRank: 14, desc: 'Der Kranz der Sieger.' },
  { id: 'pcrown', slot: 'head', name: 'Diamantkrone', price: 2400, minRank: 9, pro: true, desc: 'Pro-Skin mit funkelnden Diamanten.' },
  { id: 'glasses', slot: 'face', name: 'Sonnenbrille', price: 80, minRank: 1, desc: 'Cool bleiben, auch bei Disagio.' },
  { id: 'nerd', slot: 'face', name: 'Lesebrille', price: 120, minRank: 2, desc: 'Fürs Kleingedruckte.' },
  { id: 'monocle', slot: 'face', name: 'Monokel', price: 260, minRank: 5, desc: 'Ein Auge fürs Detail.' },
  { id: 'mask', slot: 'face', name: 'Heldenmaske', price: 400, minRank: 7, desc: 'Retter in der Not der Klassenarbeit.' },
  { id: 'pstars', slot: 'face', name: 'Sternenbrille', price: 700, minRank: 5, pro: true, desc: 'Pro-Skin mit goldenen Sternen.' },
  { id: 'bow', slot: 'neck', name: 'Fliege', price: 100, minRank: 2, desc: 'Festlich zur Prüfung.' },
  { id: 'tie', slot: 'neck', name: 'Krawatte', price: 160, minRank: 4, desc: 'Business-Look.' },
  { id: 'medal', slot: 'neck', name: 'Goldmedaille', price: 600, minRank: 8, desc: 'Für den ersten Platz im Herzen.' },
  { id: 'chain', slot: 'neck', name: 'Goldkette', price: 1100, minRank: 10, desc: 'Schwer, golden, sehr teuer.' },
  { id: 'cape', slot: 'back', name: 'Heldenumhang', price: 450, minRank: 6, desc: 'Weht im Wind der Konjunktur.' },
  { id: 'wings', slot: 'back', name: 'Engelsflügel', price: 1400, minRank: 11, desc: 'Schwebt über allen Zahlen.' },
  { id: 'pcape', slot: 'back', name: 'Regenbogen-Umhang', price: 1900, minRank: 11, pro: true, desc: 'Pro-Skin in allen Farben.' },
];
export const SKIN_BY_ID = Object.fromEntries(SKINS.map((s) => [s.id, s]));
export const EMPTY_EQUIP = () => ({ head: '', face: '', neck: '', back: '' });

/** Bereinigt Besitz und angezogene Skins: nur bekannte Skins, jeder nur einmal, angezogen nur im passenden Slot und nur wenn gekauft. */
export function cleanOutfit(owned, equip) {
  const own = [];
  for (const id of Array.isArray(owned) ? owned : []) if (typeof id === 'string' && SKIN_BY_ID[id] && !own.includes(id)) own.push(id);
  const eq = EMPTY_EQUIP();
  if (equip && typeof equip === 'object') {
    for (const slot of Object.keys(SLOTS)) {
      const id = equip[slot];
      if (typeof id === 'string' && own.includes(id) && SKIN_BY_ID[id].slot === slot) eq[slot] = id;
    }
  }
  return { owned: own, equip: eq };
}

export const spent = (owned) => (owned || []).reduce((s, id) => s + (SKIN_BY_ID[id] ? SKIN_BY_ID[id].price : 0), 0);
/** Verfügbare Coins (nie negativ). */
export const balance = (xp, owned) => Math.max(0, coinsEarned(levelOf(xp)) - spent(owned));

/** Prüft, ob ein Skin jetzt gekauft werden darf. Gibt { ok:true } oder { ok:false, reason, text } zurück. */
export function canBuy(id, { xp, owned, pro }) {
  const s = SKIN_BY_ID[id];
  if (!s) return { ok: false, reason: 'unknown', text: 'Diesen Skin gibt es nicht.' };
  if ((owned || []).includes(id)) return { ok: false, reason: 'owned', text: 'Das hast du schon.' };
  if (rankOf(levelOf(xp)) < s.minRank) return { ok: false, reason: 'rank', text: `Ab Rang ${s.minRank}: ${RANKS[s.minRank - 1].name}` };
  if (s.pro && !pro) return { ok: false, reason: 'pro', text: 'Nur mit Pro kaufbar.' };
  const have = balance(xp, owned);
  if (have < s.price) return { ok: false, reason: 'coins', text: `Dir fehlen noch ${s.price - have} Coins.` };
  return { ok: true };
}
