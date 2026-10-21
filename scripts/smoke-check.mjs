#!/usr/bin/env node
// Checks a deployed project from the outside, with the public (anon) key only.
//   SUPABASE_URL=https://<ref>.supabase.co SUPABASE_ANON_KEY=<anon key> node scripts/smoke-check.mjs
// Read-only except one anonymous sign-in (an empty guest account, removed by the
// retention job like any abandoned visit).
const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_ANON_KEY;
if (!url || !key) {
  console.error("Set SUPABASE_URL and SUPABASE_ANON_KEY.");
  process.exit(1);
}
const H = { apikey: key, Authorization: `Bearer ${key}` };
let failed = 0;
const check = (ok, label, detail = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${detail ? ` — ${detail}` : ""}`);
};
const get = async (path, headers = H) => {
  const r = await fetch(url + path, { headers });
  const text = await r.text();
  let body = null;
  try {
    body = JSON.parse(text);
  } catch {}
  return { status: r.status, body, rows: Array.isArray(body) ? body : [] };
};

// Public data the site needs.
for (const [path, label] of [
  ["/rest/v1/settings?select=key", "settings readable"],
  ["/rest/v1/content?select=key&limit=1", "content readable"],
  ["/rest/v1/professions?select=id&limit=1", "professions readable"],
  ["/rest/v1/listed_programmes?select=id&limit=1", "listed programmes view"],
  ["/rest/v1/listed_scholarships?select=id&limit=1", "listed scholarships view"],
  ["/rest/v1/free_slots?select=id&limit=1", "free consultation times view"],
]) {
  const r = await get(path);
  check(r.status === 200, label, r.status === 200 ? `${Array.isArray(r.body) ? r.body.length : "?"} row(s)` : `HTTP ${r.status} ${r.body?.message ?? ""}`);
}
const s = await get("/rest/v1/settings?select=key,value");
const settings = Object.fromEntries(s.rows.map((x) => [x.key, x.value]));
check(settings.payments?.mode === "manual" || settings.payments?.mode === "provider", "payment mode set", JSON.stringify(settings.payments));
check(!!settings.fee?.validity_months, "file period decided (fee.validity_months)", String(settings.fee?.validity_months ?? "not set"));

// Private data must not be readable with the public key.
for (const t of ["requests", "request_personal", "payments", "staff", "documents", "callback_requests", "intro_bookings", "programmes", "universities", "scholarships", "notes", "audit_log"]) {
  const r = await get(`/rest/v1/${t}?select=*&limit=1`);
  check(r.status !== 200 || (Array.isArray(r.body) && r.body.length === 0), `public cannot read ${t}`, `HTTP ${r.status}`);
}

// No DEMO records in the public catalogue.
const demoP = await get("/rest/v1/listed_programmes?select=id&is_demo=eq.true&limit=1");
check(demoP.status === 200 && demoP.rows.length === 0, "no DEMO programmes listed");

// Placeholders left in public texts.
const c = await get("/rest/v1/content?select=key,lang,body");
const todo = c.rows.filter((x) => /\[(TO FILL|VERIFY)/i.test(x.body) && !x.key.startsWith("dest.")).map((x) => `${x.key}.${x.lang}`);
check(c.status === 200 && todo.length === 0, "public texts complete", todo.length ? `still [TO FILL]/[VERIFY]: ${todo.join(", ")}` : "");

// Auth: anonymous sign-in (students start without an account).
const a = await fetch(`${url}/auth/v1/signup`, { method: "POST", headers: { ...H, "Content-Type": "application/json" }, body: "{}" });
const anon = await a.json().catch(() => ({}));
check(a.status === 200 && !!anon.access_token, "anonymous sign-ins enabled", a.status === 200 ? "" : anon.msg ?? anon.message ?? `HTTP ${a.status}`);

// Edge Functions deployed (an empty call should be refused, not "not found").
for (const fn of ["match", "pay", "payment-webhook", "doc-url", "notify-dispatch", "staff-admin"]) {
  const r = await fetch(`${url}/functions/v1/${fn}`, { method: "POST", headers: { ...H, Authorization: `Bearer ${anon.access_token ?? key}`, "Content-Type": "application/json" }, body: "{}" });
  check(r.status !== 404, `function ${fn} deployed`, `HTTP ${r.status}`);
}

console.log(failed ? `\n${failed} check(s) failed.` : "\nAll checks passed.");
process.exit(failed ? 1 : 0);
