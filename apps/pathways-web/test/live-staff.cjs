// Live staff-management walkthrough against a local Supabase stack with the
// Mailpit mail catcher (`npx supabase start`) and a live-mode build served on
// http://127.0.0.1:5180 (the PATHWAYS_APP_URL in supabase/functions/.env).
//   SERVICE_KEY=<service role key> node test/live-staff.cjs
// Creates fictional accounts only (*.local addresses).
const { chromium } = require("playwright");
const crypto = require("crypto");
const API = "http://127.0.0.1:54321";
const MAIL = "http://127.0.0.1:54324";
const APP = "http://127.0.0.1:5180/";
const SERVICE = process.env.SERVICE_KEY;

const totp = (secret) => {
  const alpha = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const ch of secret.replace(/=+$/, "").toUpperCase()) bits += alpha.indexOf(ch).toString(2).padStart(5, "0");
  const key = Buffer.from(bits.match(/.{8}/g).map((b) => parseInt(b, 2)));
  const c = Buffer.alloc(8);
  c.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)));
  const h = crypto.createHmac("sha1", key).update(c).digest();
  const o = h[h.length - 1] & 15;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1e6).padStart(6, "0");
};
const admin = async (path, body) => {
  const r = await fetch(API + path, { method: "POST", headers: { apikey: SERVICE, Authorization: `Bearer ${SERVICE}`, "Content-Type": "application/json", Prefer: "resolution=merge-duplicates" }, body: JSON.stringify(body) });
  const t = await r.text();
  return t ? JSON.parse(t) : null;
};

const signIn = async (p, email, password, secret) => {
  await p.goto(APP + "#/staff");
  await p.fill('input[type="email"]', email);
  await p.fill('input[type="password"]', password);
  await p.getByRole("button", { name: "Continue" }).click();
  let s = secret;
  const shown = p.locator('[data-testid="totp-secret"]');
  if (await shown.waitFor({ timeout: 5000 }).then(() => true).catch(() => false)) s = (await shown.textContent()).trim();
  await p.fill('input[inputmode="numeric"]', totp(s));
  await p.getByRole("button", { name: "Verify" }).click();
  await p.waitForSelector(".staff-nav", { timeout: 15000 });
  return s;
};

(async () => {
  const errors = [];
  // Bootstrap the first Admin (the one step that needs the service key).
  const u = await admin("/auth/v1/admin/users", { email: "first.admin@pathways.local", password: "Admin-pass-12345", email_confirm: true });
  await admin("/rest/v1/staff", { user_id: u.id, role: "admin", full_name: "First Admin", email: "first.admin@pathways.local" });

  const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  const a = await (await b.newContext({ viewport: { width: 1366, height: 900 } })).newPage();
  a.on("dialog", (d) => d.accept());
  a.on("pageerror", (e) => errors.push("admin page: " + e.message));
  await signIn(a, "first.admin@pathways.local", "Admin-pass-12345");
  await a.goto(APP + "#/staff/team");
  await a.waitForSelector("text=Invite a staff member");
  await a.fill('form input[type="email"]', "neema@pathways.local");
  await a.fill("form .field >> nth=1 >> input", "Neema Test");
  await a.getByRole("button", { name: "Send invitation" }).click();
  await a.waitForSelector("text=Invitation sent to", { timeout: 15000 }).catch(() => errors.push("invite failed: " + "see screenshot"));
  await a.screenshot({ path: process.argv[2] ? `${process.argv[2]}/staff-live-admin.png` : "staff-live-admin.png", fullPage: true });

  // The invitation email.
  await new Promise((r) => setTimeout(r, 1500));
  const list = await (await fetch(`${MAIL}/api/v1/messages`)).json();
  const msg = list.messages.find((m) => m.To.some((t) => t.Address === "neema@pathways.local"));
  if (!msg) throw new Error("no invitation email");
  const full = await (await fetch(`${MAIL}/api/v1/message/${msg.ID}`)).json();
  const link = (full.HTML || full.Text).match(/href="([^"]+verify[^"]+)"/)?.[1]?.replace(/&amp;/g, "&");
  if (!link) throw new Error("no link in invitation email");

  // Invitee: follow the link, set a password, sign in with 2-factor.
  const n = await (await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true })).newPage();
  n.on("pageerror", (e) => errors.push("invitee page: " + e.message));
  await n.goto(link);
  await n.waitForSelector("text=Choose a password", { timeout: 15000 });
  await n.fill('input[autocomplete="new-password"] >> nth=0', "Neema-pass-2026");
  await n.fill('input[autocomplete="new-password"] >> nth=1', "Neema-pass-2026");
  await n.getByRole("button", { name: "Set password" }).click();
  await n.waitForSelector("text=Your password is set");
  await signIn(n, "neema@pathways.local", "Neema-pass-2026");
  const top = await n.textContent(".topbar");
  if (!top.includes("counsellor")) errors.push("invitee role wrong: " + top);
  if (await n.locator('.staff-nav a:has-text("Staff")').count()) errors.push("counsellor sees Staff tab");

  // Admin sees the accepted invitation, then deactivates.
  await a.reload();
  await a.waitForSelector("tr:has-text('Neema Test')");
  const row = await a.textContent("tr:has-text('Neema Test')");
  if (!row.includes("Set up")) errors.push("2-factor not shown as set up: " + row);
  await a.locator("tr", { hasText: "Neema Test" }).getByRole("button", { name: "Deactivate" }).click();
  await a.waitForSelector("text=Neema Test deactivated");
  // Last-admin protection is enforced by the database even if the UI were bypassed.
  const own = await a.evaluate(async () => document.body.innerText.includes("You"));
  if (!own) errors.push("own row not marked");

  await n.goto(APP + "#/staff/inbox");
  await n.reload();
  await n.waitForTimeout(1500);
  if (await n.locator(".staff-nav").count()) errors.push("deactivated counsellor still has access");
  await b.close();
  console.log(errors.length ? "ERRORS:\n" + errors.join("\n") : "NO ERRORS");
})().catch((e) => {
  console.error("FAILED", e.message.split("\n")[0]);
  process.exit(1);
});
