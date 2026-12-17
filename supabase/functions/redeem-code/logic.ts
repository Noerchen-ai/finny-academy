// Reine Entscheidungslogik für das Einlösen des Admin-Codes (ohne Netzwerk, daher testbar).
// Der Code selbst kommt ausschließlich aus dem Supabase-Secret ADMIN_CODE und steht nirgends im Repository.

export const MAX_FAILS_USER = 5; // nach 5 Fehlversuchen wird das Konto gesperrt
export const MAX_FAILS_IP = 15; // großzügiger, damit gemeinsam genutzte Netze nicht sofort gesperrt sind
export const WINDOW = "15 minutes";
export const LOCK_USER = "10 minutes";
export const LOCK_IP = "10 minutes";

/** Vergleich in konstanter Zeit (unabhängig davon, an welcher Stelle sich die Strings unterscheiden). */
export function safeEqual(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const x = enc.encode(a);
  const y = enc.encode(b);
  let diff = x.length ^ y.length;
  const n = Math.max(x.length, y.length);
  for (let i = 0; i < n; i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

export function normalizeCode(v: unknown): string {
  return typeof v === "string" ? v.trim().slice(0, 64) : "";
}

export interface Store {
  lockStatus(key: string): Promise<string | null>;
  registerFail(key: string, max: number, win: string, lock: string): Promise<{ fails: number; locked_until: string | null }>;
  reset(key: string): Promise<void>;
  grantAdmin(userId: string): Promise<void>;
}

export interface Input {
  secret: string | undefined;
  code: unknown;
  user: { id: string; emailConfirmed: boolean; banned: boolean } | null;
  ip: string;
}

export interface Result {
  status: number;
  body: Record<string, unknown>;
}

export async function redeem(inp: Input, store: Store): Promise<Result> {
  if (!inp.user) return { status: 401, body: { ok: false, error: "not_authenticated" } };
  if (!inp.secret || inp.secret.length < 4) return { status: 503, body: { ok: false, error: "not_configured" } };
  if (!inp.user.emailConfirmed) return { status: 403, body: { ok: false, error: "email_not_confirmed" } };
  if (inp.user.banned) return { status: 403, body: { ok: false, error: "banned" } };

  const uKey = `user:${inp.user.id}`;
  const iKey = `ip:${inp.ip || "unknown"}`;

  // Läuft eine Sperre? Dann wird der Code gar nicht erst geprüft.
  const locks = await Promise.all([store.lockStatus(uKey), store.lockStatus(iKey)]);
  const active = locks.filter((x): x is string => !!x).sort().pop();
  if (active) return { status: 429, body: { ok: false, error: "locked", locked_until: active } };

  const code = normalizeCode(inp.code);
  if (code && safeEqual(code, inp.secret)) {
    await store.reset(uKey);
    await store.grantAdmin(inp.user.id);
    return { status: 200, body: { ok: true } };
  }

  const u = await store.registerFail(uKey, MAX_FAILS_USER, WINDOW, LOCK_USER);
  const i = await store.registerFail(iKey, MAX_FAILS_IP, WINDOW, LOCK_IP);
  const lockedUntil = [u.locked_until, i.locked_until].filter((x): x is string => !!x).sort().pop();
  if (lockedUntil) return { status: 429, body: { ok: false, error: "locked", locked_until: lockedUntil } };
  return { status: 400, body: { ok: false, error: "wrong_code", remaining: Math.max(0, MAX_FAILS_USER - u.fails) } };
}
