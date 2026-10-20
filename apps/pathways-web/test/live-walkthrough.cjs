// End-to-end against a local Supabase stack (`supabase start`, migrations and
// supabase/dev/seed_demo.sql loaded) and a live-mode build served on :5182:
//   VITE_SUPABASE_URL=http://127.0.0.1:54321 VITE_SUPABASE_ANON_KEY=<anon> VITE_PAYMENTS_SANDBOX=1 npx vite build --outDir dist-live
//   npx vite preview --outDir dist-live --port 5182 --strictPort
//   SERVICE_KEY=<service role key> node test/live-walkthrough.cjs /tmp/live-shots
// Uses the fictional test number 255712345670 (code 123456 in supabase/config.toml).
const { chromium } = require("playwright");
const crypto = require("crypto");
const fs = require("fs");
const SHOTS = process.argv[2] || "live-shots";
fs.mkdirSync(SHOTS, { recursive: true });
const API = "http://127.0.0.1:54321";
const SERVICE = process.env.SERVICE_KEY;
const base = "http://localhost:5182/";

const totp = (secret) => {
  const alpha = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const ch of secret.replace(/=+$/, "").toUpperCase()) bits += alpha.indexOf(ch).toString(2).padStart(5, "0");
  const key = Buffer.from(bits.match(/.{8}/g).map((b) => parseInt(b, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)));
  const h = crypto.createHmac("sha1", key).update(counter).digest();
  const o = h[h.length - 1] & 15;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1e6).padStart(6, "0");
};

const admin = async (path, body, method = "POST") => {
  const r = await fetch(API + path, { method, headers: { apikey: SERVICE, Authorization: `Bearer ${SERVICE}`, "Content-Type": "application/json", Prefer: "resolution=merge-duplicates" }, body: body && JSON.stringify(body) });
  const t = await r.text();
  if (!r.ok && r.status !== 422) throw new Error(`${path} ${r.status} ${t}`);
  return t ? JSON.parse(t) : null;
};

let failPage = null;
(async () => {
  // Staff account (fictional).
  const email = "dri.test@pathways.local";
  let user = await admin("/auth/v1/admin/users", { email, password: "Test-password-123", email_confirm: true }).catch(() => null);
  if (!user?.id) {
    const list = await admin("/auth/v1/admin/users?per_page=200", null, "GET");
    user = list.users.find((u) => u.email === email);
  }
  await admin("/rest/v1/staff", { user_id: user.id, role: "dri", full_name: "Test DRI" });
  // This walkthrough exercises the sandbox provider; production starts in manual mode (P-D20).
  await admin("/rest/v1/settings", { key: "payments", value: { mode: "provider" } });

  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  const ctx = await browser.newContext({ viewport: { width: 360, height: 640 }, isMobile: true, hasTouch: true, locale: "en-GB" });
  const page = await ctx.newPage();
  failPage = page;
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  let n = 0;
  const shot = async (name, p = page) => {
    await p.waitForTimeout(300);
    await p.screenshot({ path: `${SHOTS}/${String(++n).padStart(2, "0")}-${name}.png`, fullPage: true });
  };
  const next = async () => {
    const before = await page.evaluate(() => location.hash);
    await page.locator(".actionbar .btn.primary").click();
    await page.waitForFunction((h) => location.hash !== h, before, { timeout: 8000 }).catch(() => undefined);
    await page.waitForTimeout(300);
  };
  const pick = (label) => page.getByRole("radio", { name: label, exact: true }).click();

  await page.goto(base);
  await page.waitForSelector(".hero");
  await page.getByRole("button", { name: "Start" }).click();
  await page.fill('input[type="tel"]', "0712 345 670");
  await page.locator(".check input").first().check();
  await next();
  await page.waitForSelector("text=What profession");
  await page.fill(".field input", "Nurse");
  await next();
  await pick("Form 6 (ACSEE)"); await next();
  await page.fill('input[type="number"]', "2026"); await next();
  await page.fill(".field input", "Physics, Chemistry, Biology"); await page.selectOption("select", "2"); await next();
  await pick("Bachelor's degree"); await next();
  await pick("Not sure yet"); await next();
  await page.getByRole("button", { name: "India" }).click(); await next();
  await page.getByRole("radio", { name: /TZS 10M – 20M/ }).click(); await next();
  await pick("Family savings"); await next();
  await pick("English only"); await next();
  await pick("Not yet"); await next();
  await next();
  await page.waitForSelector("text=Your top matches", { timeout: 15000 });
  await page.waitForSelector(".swipe > .card", { timeout: 15000 });
  await shot("live-results");
  console.log("live result cards:", await page.locator(".swipe > .card").count());
  // Link the phone (SMS code) so the file can be opened from another phone.
  await page.getByRole("button", { name: /Send code/ }).click();
  await page.fill('input[autocomplete="one-time-code"]', "123456");
  await page.getByRole("button", { name: "Verify" }).click();
  await page.waitForSelector("text=Confirmed.", { timeout: 10000 }).catch(() => errors.push("phone linking failed"));
  await shot("live-linked");
  await page.locator(".swipe > .card").first().getByRole("button", { name: "Choose this option" }).click();
  await next();
  await page.locator(".check input").check();
  await next();
  await page.waitForSelector("text=Personal details");
  await page.fill('input[autocomplete="name"]', "Test Student Live");
  await page.fill('input[type="date"]', "2004-04-04");
  await page.selectOption(".field select >> nth=0", "female");
  await page.fill('input[autocomplete="street-address"]', "Test Street 1");
  await page.selectOption(".field select >> nth=1", "Mwanza");
  await next();
  await page.locator(".check input").check();
  // A real image upload to storage (passport page).
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
  await page.locator('.doc input[type="file"]').nth(1).setInputFiles({ name: "passport.png", mimeType: "image/png", buffer: png });
  await page.waitForSelector(".pill:has-text('Uploaded')", { timeout: 10000 }).catch(() => errors.push("passport upload failed"));
  await next();
  await next(); // guardian optional (adult)
  const rows = page.locator(".doc");
  for (let i = 0; i < (await rows.count()); i++) {
    await rows.nth(i).locator('input[type="file"]').nth(1).setInputFiles({ name: "doc.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4 test") });
    await page.waitForTimeout(1200);
  }
  await shot("live-documents");
  await next();
  await next();
  await page.fill("textarea", Array.from({ length: 180 }, (_, i) => `word${i}`).join(" "));
  await next();
  await page.fill("textarea", "Family savings.");
  await next();
  await page.fill(".field input >> nth=0", "Test Contact");
  await page.fill(".field input >> nth=1", "Aunt");
  await page.fill(".field input >> nth=2", "0712000001");
  await next();
  await page.locator(".check input").check();
  await page.waitForTimeout(500);
  await next();
  await page.waitForSelector("text=Document checklist");
  await page.waitForTimeout(500);
  await shot("live-review");
  await next();
  await page.waitForSelector("text=Open your file");
  await page.locator(".card .check input").check();
  await next();
  await page.waitForSelector("text=Payment received", { timeout: 30000 }).catch(() => errors.push("payment did not complete"));
  await shot("live-receipt");
  const fileNo = ((await page.textContent("body")).match(/SA-\d{4}-\d{3,}/) || [])[0];
  console.log("live file number:", fileNo);
  await next();
  await page.waitForSelector("text=My file");
  await shot("live-file");

  // Staff on desktop: password, enrol TOTP, inbox, file, document link.
  const desk = await browser.newContext({ viewport: { width: 1366, height: 900 } });
  const s = await desk.newPage();
  s.on("pageerror", (e) => errors.push(e.message));
  await s.goto(base + "#/staff");
  await s.fill('input[type="email"]', email);
  await s.fill('input[type="password"]', "Test-password-123");
  await s.getByRole("button", { name: "Continue" }).click();
  const secret = await s.locator('[data-testid="totp-secret"]').textContent({ timeout: 10000 });
  await s.fill('input[inputmode="numeric"]', totp(secret.trim()));
  await s.getByRole("button", { name: "Verify" }).click();
  await s.waitForSelector("tr.click", { timeout: 15000 });
  await shot("live-staff-inbox", s);
  await s.locator("tr.click").first().click();
  await s.waitForSelector("text=Offer-letter details");
  await s.waitForTimeout(800);
  await shot("live-staff-file", s);
  const [popup] = await Promise.all([desk.waitForEvent("page", { timeout: 10000 }).catch(() => null), s.getByRole("button", { name: "View (logged)" }).first().click()]);
  if (!popup || !popup.url().includes("/storage/v1/object/sign/")) errors.push("signed document link not opened: " + popup?.url());
  await s.locator("select").first().selectOption("applied");
  await s.waitForTimeout(800);
  for (const p of ["payments", "analytics", "catalogue"]) {
    await s.goto(base + `#/staff/${p}`);
    await s.waitForTimeout(1200);
    await shot(`live-staff-${p}`, s);
  }
  await browser.close();
  console.log(errors.length ? "ERRORS:\n" + errors.join("\n") : "NO ERRORS");
})().catch(async (e) => {
  if (failPage) await failPage.screenshot({ path: `${SHOTS}/FAILED.png`, fullPage: true }).catch(() => undefined);
  console.error("FAILED", e.message.split("\n")[0]);
  process.exit(1);
});
