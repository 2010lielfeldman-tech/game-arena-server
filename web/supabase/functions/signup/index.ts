// Deployed as a Supabase Edge Function. Creates a user with a synthetic
// email (username-based accounts) and email_confirm:true so no email
// delivery is needed — Supabase hosted projects require email confirmation
// by default, which a fake @nexchat.local address could never satisfy.
import { createClient } from "jsr:@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(obj: unknown, status: number) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { ...CORS, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "METHOD_NOT_ALLOWED" }, 405);

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return json({ error: "BAD_JSON" }, 400);
  }

  const usernameRaw = String(body.username ?? "").trim();
  const username = usernameRaw.toLowerCase();
  const password = String(body.password ?? "");
  const color = String(body.color ?? "#5865F2");
  const emoji = String(body.emoji ?? "🙂");

  if (!username || username.length < 2 || username.length > 20 || !/^[a-z0-9_.-]+$/.test(username)) {
    return json({ error: "BAD_NAME" }, 400);
  }
  if (!password || password.length < 6) {
    return json({ error: "BAD_PASS" }, 400);
  }

  const admin = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  const { data: existing } = await admin
    .from("profiles")
    .select("id")
    .eq("username", username)
    .maybeSingle();
  if (existing) return json({ error: "NAME_TAKEN" }, 409);

  const email = `${username}@nexchat.local`;
  const { error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { username: usernameRaw, color, emoji },
  });

  if (error) {
    const msg = (error.message || "").toLowerCase();
    if (msg.includes("already") || msg.includes("registered") || msg.includes("duplicate")) {
      return json({ error: "NAME_TAKEN" }, 409);
    }
    return json({ error: "SIGNUP_FAILED", detail: error.message }, 400);
  }

  return json({ ok: true, email }, 200);
});
