// Anbindung an Supabase (Anmeldung per E-Mail-Code, Datenbank mit Row Level Security, Edge Function für den Admin-Code).
// Öffentliche Werte (Project URL, anon key) kommen beim Build aus GitHub-Secrets, nicht aus dem Code.
import { createClient } from '@supabase/supabase-js';
import { toRows, fromRows } from './mapping.js';

const URL_ = import.meta.env.VITE_SUPABASE_URL;
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;

function friendly(err) {
  const m = String(err?.message || err || '');
  if (/rate limit|too many|over_email_send_rate_limit|security purposes/i.test(m)) return 'Zu viele Anfragen. Bitte warte kurz und versuche es dann noch einmal.';
  if (/expired|invalid|otp/i.test(m)) return 'Der Code stimmt nicht oder ist abgelaufen. Fordere bei Bedarf einen neuen an.';
  if (/Failed to fetch|NetworkError|Load failed/i.test(m)) return 'Keine Verbindung zum Server. Prüfe dein Internet und versuche es erneut.';
  if (/invalid.*email|email.*invalid|valid email/i.test(m)) return 'Diese E-Mail-Adresse sieht nicht richtig aus.';
  return 'Das hat nicht geklappt. Bitte versuche es noch einmal.';
}

async function readFnError(error) {
  try {
    if (error?.context && typeof error.context.json === 'function') return await error.context.json();
  } catch { /* ignorieren */ }
  return { ok: false, error: 'server' };
}

function makeSupabase() {
  const sb = createClient(URL_, KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: 'finny-auth' } });
  const rpc = async (fn, args) => { const { data, error } = await sb.rpc(fn, args); if (error) throw error; return data; };
  return {
    mode: 'supabase',
    async getSession() {
      const { data } = await sb.auth.getSession();
      const u = data?.session?.user;
      return u ? { id: u.id, email: u.email } : null;
    },
    onAuth(cb) {
      const { data } = sb.auth.onAuthStateChange((ev, session) => cb(ev, session?.user ? { id: session.user.id, email: session.user.email } : null));
      return () => data.subscription.unsubscribe();
    },
    async sendCode(email) {
      const { error } = await sb.auth.signInWithOtp({ email, options: { shouldCreateUser: true } });
      if (error) throw new Error(friendly(error));
    },
    async verifyCode(email, token) {
      const { data, error } = await sb.auth.verifyOtp({ email, token, type: 'email' });
      if (error) throw new Error(friendly(error));
      const u = data?.user;
      return u ? { id: u.id, email: u.email } : null;
    },
    async signOut() { await sb.auth.signOut(); },
    async load(uid) {
      const [pr, pg, st] = await Promise.all([
        sb.from('profiles').select('*').eq('id', uid).maybeSingle(), // alle Spalten: so läuft die Seite auch, bevor eine neue Spalte ankommt
        sb.from('progress').select('*').eq('user_id', uid).maybeSingle(),
        sb.from('settings').select('*').eq('user_id', uid).maybeSingle(),
      ]);
      if (pr.error) throw pr.error;
      if (pg.error) throw pg.error;
      if (st.error) throw st.error;
      return { account: pr.data, progress: pg.data, settings: st.data, P: fromRows(pg.data, st.data) };
    },
    async save(uid, P) {
      const rows = toRows(P);
      const [a, b] = await Promise.all([
        sb.from('progress').upsert({ user_id: uid, ...rows.progress }, { onConflict: 'user_id' }),
        sb.from('settings').upsert({ user_id: uid, ...rows.settings }, { onConflict: 'user_id' }),
      ]);
      if (a.error) throw a.error;
      if (b.error) throw b.error;
    },
    async setName(uid, name) {
      const { error } = await sb.from('profiles').update({ display_name: name }).eq('id', uid);
      if (error) throw error;
    },
    async setShowOnBoard(uid, show) {
      const { error } = await sb.from('profiles').update({ show_on_board: !!show }).eq('id', uid);
      if (error) throw error;
    },
    leaderboard: (sort = 'xp') => rpc('leaderboard', { p_sort: sort, p_limit: 100 }),
    async touchSeen() { try { await rpc('touch_seen'); } catch { /* unkritisch */ } },
    async questions() {
      const { data, error } = await sb.from('custom_questions').select('*').eq('active', true).limit(500);
      if (error) throw error;
      return data || [];
    },
    async redeemCode(code) {
      const { data, error } = await sb.functions.invoke('redeem-code', { body: { code } });
      if (error) return await readFnError(error);
      return data;
    },
    async deleteAccount() { await rpc('delete_own_account'); await sb.auth.signOut(); },
    admin: {
      stats: () => rpc('admin_stats'),
      users: (search = '', limit = 50, offset = 0) => rpc('admin_list_users', { p_search: search, p_limit: limit, p_offset: offset }),
      setBanned: (id, v) => rpc('admin_set_banned', { p_user: id, p_banned: v }),
      setPlan: (id, plan) => rpc('admin_set_plan', { p_user: id, p_plan: plan }),
      setRole: (id, role) => rpc('admin_set_role', { p_user: id, p_role: role }),
      resetProgress: (id) => rpc('admin_reset_progress', { p_user: id }),
      async questions() {
        const { data, error } = await sb.from('custom_questions').select('*').order('created_at', { ascending: false }).limit(500);
        if (error) throw error;
        return data || [];
      },
      async saveQuestion(q, uid) {
        const row = { topic: q.topic, difficulty: q.difficulty, kind: q.kind, question: q.question, options: q.options, correct: q.correct, hint: q.hint, explanation: q.explanation, active: q.active };
        const r = q.id ? await sb.from('custom_questions').update(row).eq('id', q.id) : await sb.from('custom_questions').insert({ ...row, created_by: uid });
        if (r.error) throw r.error;
      },
      async deleteQuestion(id) { const { error } = await sb.from('custom_questions').delete().eq('id', id); if (error) throw error; },
    },
  };
}

export async function createBackend() {
  if (import.meta.env.VITE_DEMO === '1') {
    const m = await import('./backend-demo.js');
    return m.makeDemo();
  }
  if (!URL_ || !KEY) return { mode: 'none' };
  return makeSupabase();
}
