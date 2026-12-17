// Zuordnung zwischen dem App-Profil P (so arbeitet die App) und den Datenbank-Zeilen (progress + settings).
// Reine Funktionen, daher ohne Browser testbar (tests/mapping.test.mjs).

import { cleanOutfit, EMPTY_EQUIP, SKIN_BY_ID } from './progress.js';

export const DEF = () => ({
  v: 8, xp: 0, answered: 0, first: 0, topics: {}, hist: [], sound: true, owned: [], equip: EMPTY_EQUIP(), car: 0, theme: 'auto',
  raceBest: 0, chess: { w: 0, l: 0, d: 0 }, ai: { day: '', n: 0 }, exams: [], updated: 0,
});

const THEMES = ['auto', 'light', 'dark'];
const int = (v, lo = 0, hi = 1e7) => Math.min(hi, Math.max(lo, Math.round(Number(v) || 0)));
const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);

/** Macht aus beliebigen (auch alten lokalen) Daten ein gültiges Profil. Das Feld "pro" wird bewusst ignoriert. */
export function mergeProfile(raw) {
  const d = DEF();
  if (!isObj(raw)) return d;
  d.xp = int(raw.xp);
  d.answered = int(raw.answered);
  d.first = Math.min(int(raw.first), d.answered);
  d.raceBest = int(raw.raceBest);
  if (isObj(raw.topics)) d.topics = raw.topics;
  if (Array.isArray(raw.hist)) d.hist = raw.hist.slice(-200);
  if (Array.isArray(raw.exams)) d.exams = raw.exams.slice(-50);
  if (isObj(raw.chess)) d.chess = { w: int(raw.chess.w), l: int(raw.chess.l), d: int(raw.chess.d) };
  if (isObj(raw.ai)) d.ai = { day: typeof raw.ai.day === 'string' ? raw.ai.day.slice(0, 10) : '', n: int(raw.ai.n) };
  if (typeof raw.sound === 'boolean') d.sound = raw.sound;
  const o = cleanOutfit(raw.owned, raw.equip);
  d.owned = o.owned; d.equip = o.equip;
  if (THEMES.includes(raw.theme)) d.theme = raw.theme;
  d.car = int(raw.car, 0, 4);
  d.updated = Number(raw.updated) || 0;
  return d;
}

/** App-Profil -> Zeilen für die Tabellen progress und settings. */
export function toRows(P) {
  return {
    progress: {
      xp: int(P.xp), answered: int(P.answered), first_try: Math.min(int(P.first), int(P.answered)),
      race_best: int(P.raceBest), chess: { w: int(P.chess?.w), l: int(P.chess?.l), d: int(P.chess?.d) },
      topics: P.topics || {}, hist: (P.hist || []).slice(-200), exams: (P.exams || []).slice(-50),
    },
    settings: {
      sound: !!P.sound, car: int(P.car, 0, 4),
      theme: THEMES.includes(P.theme) ? P.theme : 'auto',
      ai_day: P.ai?.day ? P.ai.day : null, ai_count: int(P.ai?.n),
      ...outfitRows(P),
    },
  };
}

function outfitRows(P) {
  const o = cleanOutfit(P.owned, P.equip);
  return { owned_skins: o.owned, equipped: Object.fromEntries(Object.entries(o.equip).filter(([, v]) => v)) };
}

/** Zeilen aus der Datenbank -> App-Profil. */
export function fromRows(progress, settings) {
  const p = progress || {}, s = settings || {};
  return mergeProfile({
    xp: p.xp, answered: p.answered, first: p.first_try, raceBest: p.race_best, chess: p.chess,
    topics: p.topics, hist: p.hist, exams: p.exams,
    sound: s.sound, car: s.car, theme: s.theme, ai: { day: s.ai_day || '', n: s.ai_count },
    ...legacyOutfit(s),
    updated: p.updated_at ? Date.parse(p.updated_at) : 0,
  });
}

// Wer vor dem Shop schon Brille oder Krone aufhatte, behält sie (einmaliges Geschenk beim Laden).
function legacyOutfit(s) {
  const owned = Array.isArray(s.owned_skins) ? s.owned_skins.slice() : [];
  const equip = s.equipped && typeof s.equipped === 'object' ? { ...s.equipped } : {};
  const old = s.skin;
  if ((old === 'glasses' || old === 'crown') && !owned.includes(old)) {
    owned.push(old);
    if (!equip[SKIN_BY_ID[old].slot]) equip[SKIN_BY_ID[old].slot] = old;
  }
  return { owned, equip };
}

/** Ist ein Profil noch unberührt? */
export const isEmpty = (P) => !P || (P.xp === 0 && P.answered === 0 && !(P.exams && P.exams.length) && !P.raceBest && !(P.chess && (P.chess.w || P.chess.l || P.chess.d)));

/** Wählt aus mehreren lokalen Profilen das mit dem meisten Fortschritt. */
export function bestLocal(list) {
  let best = null;
  for (const it of list) {
    if (!it || isEmpty(it.profile)) continue;
    if (!best || it.profile.xp > best.profile.xp || (it.profile.xp === best.profile.xp && it.profile.answered > best.profile.answered)) best = it;
  }
  return best;
}

/** Fasst zwei Profile zusammen, ohne etwas zu verlieren (für den Fall, dass Gerät und Konto beide Fortschritt haben). */
export function mergeBest(a, b) {
  const [hi, lo] = (b.xp > a.xp || (b.xp === a.xp && b.answered > a.answered)) ? [b, a] : [a, b];
  const r = mergeProfile(hi);
  r.raceBest = Math.max(a.raceBest, b.raceBest);
  r.chess = { w: Math.max(a.chess.w, b.chess.w), l: Math.max(a.chess.l, b.chess.l), d: Math.max(a.chess.d, b.chess.d) };
  r.exams = (hi.exams.length >= lo.exams.length ? hi.exams : lo.exams).slice();
  r.updated = Math.max(a.updated, b.updated);
  const o = cleanOutfit([...a.owned, ...b.owned], hi.equip);
  r.owned = o.owned; r.equip = o.equip;
  return r;
}
