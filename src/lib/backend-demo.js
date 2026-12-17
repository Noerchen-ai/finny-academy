// Demo-Backend NUR für die Vorschau (npm run build:demo). Alles liegt im localStorage dieses Browsers.
// Es wird im normalen Build nicht eingebunden. Der Demo-Code unten ist kein echter Zugang.
import { toRows, fromRows, DEF } from './mapping.js';

const DB = 'finny-demo-db', SES = 'finny-demo-session', LOCK = 'finny-demo-lock';
const DEMO_ADMIN_CODE = 'demo';
const uid = () => 'u-' + Math.random().toString(36).slice(2, 10);
const now = () => new Date().toISOString();

function seed() {
  const names = [['lena', 'Lena'], ['tim', 'Tim'], ['sofia', 'Sofia'], ['mert', 'Mert'], ['jana', 'Jana'], ['paul', 'Paul']];
  const users = {};
  names.forEach(([n, d], i) => {
    const id = 'seed-' + n, P = DEF();
    P.xp = [820, 120, 1240, 45, 560, 0][i]; P.raceBest = [34, 0, 52, 8, 0, 0][i]; P.chess = { w: [2, 0, 5, 0, 1, 0][i], l: 1, d: 0 }; P.answered = [96, 14, 150, 5, 70, 0][i]; P.first = Math.round(P.answered * .7);
    P.topics = P.answered ? { inv: { n: Math.round(P.answered / 3), ok: Math.round(P.answered / 4) }, kz: { n: Math.round(P.answered / 4), ok: Math.round(P.answered / 6) } } : {};
    users[id] = { account: { id, email: `${n}.schule@beispiel.de`, display_name: d, role: 'user', plan: i % 3 === 0 ? 'pro' : 'free', banned: false, show_on_board: true, created_at: new Date(Date.now() - (i + 1) * 864e5 * 3).toISOString(), last_seen_at: new Date(Date.now() - i * 864e5).toISOString() }, P };
  });
  return { users, emails: {}, questions: [] };
}
const read = () => { try { return JSON.parse(localStorage.getItem(DB)) || seed(); } catch { return seed(); } };
const write = (d) => { try { localStorage.setItem(DB, JSON.stringify(d)); } catch { /* voll */ } };

export function makeDemo() {
  let listeners = [];
  const cur = () => { try { return JSON.parse(localStorage.getItem(SES)); } catch { return null; } };
  const need = (d) => { const s = cur(); if (!s || !d.users[s.id]) throw new Error('nicht angemeldet'); return d.users[s.id]; };
  const isAdmin = (d) => { const u = need(d); return u.account.role === 'admin' && !u.account.banned; };
  const adminOnly = (d) => { if (!isAdmin(d)) throw new Error('Nur für Admins'); };
  const emit = (ev, u) => listeners.forEach((f) => f(ev, u));
  return {
    mode: 'demo',
    demoHint: 'Demo ohne Server. Anmelde-Code steht unter dem Feld, Admin-Code: „demo“.',
    async getSession() { const s = cur(); return s ? { id: s.id, email: s.email } : null; },
    onAuth(cb) { listeners.push(cb); return () => { listeners = listeners.filter((f) => f !== cb); }; },
    async sendCode(email) {
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error('Diese E-Mail-Adresse sieht nicht richtig aus.');
      sessionStorage.setItem('finny-demo-otp', JSON.stringify({ email, code: '123456' }));
      return { demoCode: '123456' };
    },
    async verifyCode(email, token) {
      const o = JSON.parse(sessionStorage.getItem('finny-demo-otp') || 'null');
      if (!o || o.email !== email || o.code !== String(token).trim()) throw new Error('Der Code stimmt nicht oder ist abgelaufen. Fordere bei Bedarf einen neuen an.');
      const d = read();
      let id = d.emails[email.toLowerCase()];
      if (!id) {
        id = uid(); d.emails[email.toLowerCase()] = id;
        d.users[id] = { account: { id, email, display_name: email.split('@')[0].slice(0, 40), role: 'user', plan: 'free', banned: false, show_on_board: true, created_at: now(), last_seen_at: now() }, P: DEF() };
        write(d);
      }
      const s = { id, email };
      localStorage.setItem(SES, JSON.stringify(s));
      emit('SIGNED_IN', s);
      return s;
    },
    async signOut() { localStorage.removeItem(SES); emit('SIGNED_OUT', null); },
    async load(id) {
      const d = read(), u = d.users[id];
      if (!u) throw new Error('Konto nicht gefunden');
      const rows = toRows(u.P);
      return { account: u.account, progress: rows.progress, settings: rows.settings, P: fromRows({ ...rows.progress, updated_at: u.P.updated ? new Date(u.P.updated).toISOString() : null }, rows.settings) };
    },
    async save(id, P) {
      const d = read(), u = d.users[id];
      if (!u) throw new Error('Konto nicht gefunden');
      if (u.account.banned) throw new Error('Konto gesperrt');
      u.P = { ...P, updated: Date.now() };
      write(d);
    },
    async setName(id, name) { const d = read(); d.users[id].account.display_name = name.slice(0, 40); write(d); },
    async setShowOnBoard(id, show) { const d = read(); d.users[id].account.show_on_board = !!show; write(d); },
    // Gleiche Regeln wie die Datenbankfunktion public.leaderboard(): nur Name und Punkte, nie die E-Mail.
    async leaderboard(sort = 'xp') {
      const d = read(), me = need(d).account.id;
      const val = { xp: (p) => p.xp, race: (p) => p.raceBest, chess: (p) => (p.chess && p.chess.w) || 0 }[sort];
      if (!val) throw new Error('Unbekannte Sortierung');
      const nm = (a) => {
        const n = (a.display_name || '').trim();
        return !n || n.toLowerCase() === a.email.split('@')[0].toLowerCase() || n.includes('@') ? 'Fuchs-' + a.id.replace(/[^a-z0-9]/gi, '').slice(-4).toUpperCase() : n.slice(0, 24);
      };
      const all = Object.values(d.users).filter((u) => !u.account.banned && u.account.show_on_board !== false)
        .map((u) => ({ id: u.account.id, name: nm(u.account), xp: u.P.xp, answered: u.P.answered, race_best: u.P.raceBest || 0, chess_wins: (u.P.chess && u.P.chess.w) || 0, score: val(u.P) }))
        .filter((r) => sort === 'xp' || r.score > 0)
        .sort((a, b) => b.score - a.score || b.xp - a.xp || b.answered - a.answered || a.name.localeCompare(b.name));
      return all.map((r, i) => ({ rank: all.findIndex((x) => x.score === r.score) + 1, name: r.name, xp: r.xp, answered: r.answered, race_best: r.race_best, chess_wins: r.chess_wins, is_me: r.id === me, total: all.length }))
        .filter((r, i) => i < 100 || r.is_me);
    },
    async touchSeen() { const d = read(), s = cur(); if (s && d.users[s.id]) { d.users[s.id].account.last_seen_at = now(); write(d); } },
    async questions() { return read().questions.filter((q) => q.active); },
    async redeemCode(code) {
      const d = read(), u = need(d);
      let l = {}; try { l = JSON.parse(localStorage.getItem(LOCK)) || {}; } catch { /* leer */ }
      if (l.until && l.until > Date.now()) return { ok: false, error: 'locked', locked_until: new Date(l.until).toISOString() };
      if (String(code).trim().toLowerCase() === DEMO_ADMIN_CODE) {
        u.account.role = 'admin'; u.account.plan = 'pro'; write(d); localStorage.removeItem(LOCK);
        return { ok: true };
      }
      l.fails = (l.fails || 0) + 1;
      if (l.fails >= 5) { l = { until: Date.now() + 10 * 60000, fails: 0 }; localStorage.setItem(LOCK, JSON.stringify(l)); return { ok: false, error: 'locked', locked_until: new Date(l.until).toISOString() }; }
      localStorage.setItem(LOCK, JSON.stringify(l));
      return { ok: false, error: 'wrong_code', remaining: 5 - l.fails };
    },
    async deleteAccount() { const d = read(), s = cur(); delete d.users[s.id]; write(d); localStorage.removeItem(SES); emit('SIGNED_OUT', null); },
    admin: {
      async stats() {
        const d = read(); adminOnly(d);
        const us = Object.values(d.users), wk = Date.now() - 7 * 864e5, topics = {};
        us.forEach((u) => Object.entries(u.P.topics || {}).forEach(([k, v]) => { topics[k] = topics[k] || { n: 0, ok: 0 }; topics[k].n += v.n || 0; topics[k].ok += v.ok || 0; }));
        return {
          users: us.length, active_7d: us.filter((u) => Date.parse(u.account.last_seen_at) > wk).length, new_7d: us.filter((u) => Date.parse(u.account.created_at) > wk).length,
          pro: us.filter((u) => u.account.plan === 'pro' || u.account.role === 'admin').length, admins: us.filter((u) => u.account.role === 'admin').length,
          banned: us.filter((u) => u.account.banned).length, xp_total: us.reduce((s, u) => s + u.P.xp, 0), answered: us.reduce((s, u) => s + u.P.answered, 0),
          first_try: us.reduce((s, u) => s + u.P.first, 0), topics, questions: d.questions.filter((q) => q.active).length,
        };
      },
      async users(search = '') {
        const d = read(); adminOnly(d);
        const q = search.toLowerCase();
        return Object.values(d.users).filter((u) => !q || u.account.email.toLowerCase().includes(q) || u.account.display_name.toLowerCase().includes(q))
          .sort((a, b) => b.account.created_at.localeCompare(a.account.created_at))
          .map((u) => ({ ...u.account, xp: u.P.xp, answered: u.P.answered, first_try: u.P.first }));
      },
      async setBanned(id, v) { const d = read(); adminOnly(d); if (id === cur().id) throw new Error('Du kannst dich nicht selbst sperren'); d.users[id].account.banned = v; write(d); },
      async setPlan(id, plan) { const d = read(); adminOnly(d); d.users[id].account.plan = plan; write(d); },
      async setRole(id, role) { const d = read(); adminOnly(d); if (id === cur().id) throw new Error('Du kannst deine eigene Rolle nicht ändern'); d.users[id].account.role = role; write(d); },
      async resetProgress(id) { const d = read(); adminOnly(d); const keep = d.users[id].P; d.users[id].P = { ...DEF(), sound: keep.sound, skin: keep.skin, car: keep.car, theme: keep.theme }; write(d); },
      async questions() { const d = read(); adminOnly(d); return d.questions; },
      async saveQuestion(q, uid_) {
        const d = read(); adminOnly(d);
        if (q.id) { const i = d.questions.findIndex((x) => x.id === q.id); if (i >= 0) d.questions[i] = { ...d.questions[i], ...q }; }
        else d.questions.unshift({ ...q, id: uid(), created_by: uid_, created_at: now() });
        write(d);
      },
      async deleteQuestion(id) { const d = read(); adminOnly(d); d.questions = d.questions.filter((q) => q.id !== id); write(d); },
    },
  };
}
