// Edge Function: Admin-Code einlösen.
// Secrets (nur in Supabase gespeichert): ADMIN_CODE.
// SUPABASE_URL, SUPABASE_ANON_KEY und SUPABASE_SERVICE_ROLE_KEY stellt Supabase automatisch bereit.
import { createClient } from "npm:@supabase/supabase-js@2";
import { redeem, type Store } from "./logic.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json(405, { ok: false, error: "method" });

  const url = Deno.env.get("SUPABASE_URL")!;
  const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

  const auth = req.headers.get("Authorization") ?? "";
  const token = auth.replace(/^Bearer\s+/i, "");
  const admin = createClient(url, service, { auth: { persistSession: false } });

  let user: { id: string; emailConfirmed: boolean; banned: boolean } | null = null;
  if (token) {
    const { data } = await createClient(url, anon, { auth: { persistSession: false } }).auth.getUser(token);
    if (data?.user) {
      const { data: prof } = await admin.from("profiles").select("banned").eq("id", data.user.id).maybeSingle();
      user = { id: data.user.id, emailConfirmed: !!data.user.email_confirmed_at, banned: !!prof?.banned };
    }
  }

  let body: { code?: unknown } = {};
  try { body = await req.json(); } catch { /* leerer Body = falscher Code */ }

  const ip = (req.headers.get("x-forwarded-for") ?? req.headers.get("cf-connecting-ip") ?? "unknown").split(",")[0].trim();

  const store: Store = {
    async lockStatus(key) {
      const { data, error } = await admin.rpc("code_lock_status", { p_key: key });
      if (error) throw error;
      return data as string | null;
    },
    async registerFail(key, max, win, lock) {
      const { data, error } = await admin.rpc("code_register_fail", { p_key: key, p_max: max, p_window: win, p_lock: lock });
      if (error) throw error;
      const row = Array.isArray(data) ? data[0] : data;
      return { fails: row.fails, locked_until: row.locked_until };
    },
    async reset(key) {
      const { error } = await admin.rpc("code_reset", { p_key: key });
      if (error) throw error;
    },
    async grantAdmin(id) {
      const { error } = await admin.rpc("grant_admin", { p_user: id });
      if (error) throw error;
    },
  };

  try {
    const res = await redeem({ secret: Deno.env.get("ADMIN_CODE"), code: body.code, user, ip }, store);
    return json(res.status, res.body);
  } catch (e) {
    console.error("redeem-code", e instanceof Error ? e.message : e);
    return json(500, { ok: false, error: "server" });
  }
});
