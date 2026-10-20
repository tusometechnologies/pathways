// Demo walkthrough at 360x640 with screenshots. Not part of `npm test`.
// Demo build only. Build and preview first: npm run build:demo && npx vite preview --outDir dist-demo --port 5181 --strictPort
// Then: npm i --no-save playwright && node test/walkthrough.cjs /tmp/pathways-shots
// Set CHROMIUM_PATH to use an installed Chromium.
const { chromium } = require("playwright");
const SHOTS = process.argv[2] || "shots";
const fs = require("fs");
fs.mkdirSync(SHOTS, { recursive: true });
const base = process.env.BASE || "http://localhost:5181/";
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  const ctx = await browser.newContext({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, locale: "en-GB" });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  let n = 0;
  const shot = async (name) => {
    await page.waitForTimeout(250);
    const sw = await page.evaluate(() => document.documentElement.scrollWidth);
    if (sw > 360) errors.push(`horizontal scroll on ${name}: ${sw}px`);
    await page.screenshot({ path: `${SHOTS}/${String(++n).padStart(2, "0")}-${name}.png`, fullPage: true });
  };
  const next = async () => {
    const before = await page.evaluate(() => location.hash);
    await page.locator(".actionbar .btn.primary").click();
    await page.waitForFunction((h) => location.hash !== h, before, { timeout: 4000 }).catch(() => undefined);
    await page.waitForTimeout(150);
  };
  const pick = (label) => page.getByRole("radio", { name: label, exact: true }).click();

  const MANUAL = process.env.MANUAL === "1";
  const staffLogin = async (email) => {
    await page.goto(base + "#/staff");
    await page.fill('input[type="email"]', email);
    await page.getByRole("button", { name: "Continue" }).click();
    await page.fill('input[inputmode="numeric"]', "123456");
    await page.getByRole("button", { name: "Verify" }).click();
    await page.waitForSelector(".staff-nav");
  };
  page.on("dialog", (d) => d.accept());
  if (MANUAL) {
    // Admin switches to manual payments (the launch default) before the student starts.
    await staffLogin("admin@demo");
    await page.goto(base + "#/staff/settings");
    await page.waitForSelector("text=How students pay");
    await page.locator("select", { has: page.locator('option[value="manual"]') }).selectOption("manual");
    await page.getByRole("button", { name: "Save settings" }).click();
    await page.waitForSelector("text=Saved.");
    await page.getByRole("button", { name: "Sign out" }).click();
  }
  await page.goto(base);
  await page.waitForSelector(".hero");
  // Default language follows the browser (en-GB here).
  if (!(await page.textContent("h1")).includes("Find the right path")) await page.getByRole("button", { name: "English" }).click();
  await shot("landing");
  const disc = "Partner universities also pay TUSOME a commission";
  if (!(await page.content()).includes(disc)) errors.push("disclosure missing on landing");
  await page.getByRole("button", { name: "Start" }).click();
  await page.fill('input[type="tel"]', "0712 345 670");
  await shot("contact");
  await next();
  if (!(await page.textContent("body")).includes("Please agree")) errors.push("consent not enforced");
  await page.locator(".check input").first().check();
  await next();
  await page.waitForSelector("text=What profession");
  await page.fill(".field input", "nur");
  await page.waitForTimeout(100);
  await shot("profession-suggest");
  await page.getByRole("option", { name: "Nurse" }).click();
  await shot("profession-regulated");
  await next();
  await pick("Form 6 (ACSEE)"); await shot("q1"); await next();
  await page.fill('input[type="number"]', "2026"); await next();
  await page.fill(".field input", "Physics, Chemistry, Biology");
  await page.selectOption("select", "2"); await shot("q3"); await next();
  await pick("Bachelor's degree"); await next();
  await pick("Not sure yet"); await next();
  await page.getByRole("button", { name: "India" }).click(); await shot("q6"); await next();
  await page.getByRole("radio", { name: /TZS 10M – 20M/ }).click(); await shot("q7-budget"); await next();
  await pick("Family savings"); await next();
  await pick("English only"); await next();
  await pick("Not yet"); await next();
  await page.selectOption("select >> nth=0", "Mwanza");
  await shot("q11-about");
  await next();
  await page.waitForSelector("text=Your top matches");
  await page.waitForTimeout(400);
  await shot("results");
  const cards = await page.locator(".swipe > .card").count();
  const tz = await page.locator(".tz-card").count();
  console.log("result cards:", cards, "tz cards:", tz);
  const body = await page.textContent("body");
  for (const bad of ["not approved", "fee not verified"]) if (body.includes(bad)) errors.push(`unlisted programme shown: ${bad}`);
  if (!body.includes(disc)) errors.push("disclosure missing on results");
  if (!body.includes("Indicative — confirmed in writing")) errors.push("indicative label missing");
  await page.waitForSelector("text=Scholarships you could apply for", { timeout: 5000 }).catch(() => errors.push("matching scholarships not shown on results"));
  await page.locator(".swipe > .card").first().getByRole("button", { name: "Choose this option" }).click();
  await shot("results-chosen");
  await next();
  await page.waitForSelector("text=Confirm your choice");
  await shot("confirm");
  await next();
  if (!(await page.textContent("body")).includes("Please confirm")) errors.push("no-guarantee not enforced");
  await page.locator(".check input").check();
  await next();
  // Screen 5: personal (as a 16-year-old first, to test rule 8)
  await page.waitForSelector("text=Personal details");
  const dob16 = new Date(Date.now() - 16.5 * 365 * 864e5).toISOString().slice(0, 10);
  await page.fill('input[autocomplete="name"]', "Demo Student Test");
  await page.fill('input[type="date"]', dob16);
  await page.selectOption(".field select >> nth=0", "female");
  await page.fill('input[autocomplete="street-address"]', "Demo Street 5");
  await page.selectOption(".field select >> nth=1", "Mwanza");
  await shot("info-personal");
  await next();
  await page.locator(".check input").check(); // passport to follow
  await shot("info-passport");
  await page.getByRole("button", { name: "To follow" }).click();
  await page.waitForSelector(".pill:has-text('To follow')");
  await next();
  await page.waitForSelector("text=Parent or guardian");
  await shot("info-guardian-minor");
  await next(); // skip guardian for now
  // documents: upload a small fake PDF for each required doc
  await page.waitForSelector("text=Academic documents");
  const rows = page.locator(".doc");
  const count = await rows.count();
  for (let i = 0; i < count; i++) {
    const input = rows.nth(i).locator('input[type="file"]').nth(1);
    await input.setInputFiles({ name: "doc.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4 demo") });
    await page.waitForTimeout(700);
  }
  await shot("info-documents");
  await next();
  await next(); // english
  await page.fill("textarea", Array.from({ length: 180 }, (_, i) => `word${i}`).join(" "));
  await shot("info-statement");
  await next();
  await page.fill("textarea", "My family will pay from savings.");
  await next();
  await page.fill(".field input >> nth=0", "Demo Aunt");
  await page.fill(".field input >> nth=1", "Aunt");
  await page.fill(".field input >> nth=2", "0712000001");
  await next();
  await page.locator(".check input").check();
  await shot("info-consent");
  await next();
  await page.waitForSelector("text=Document checklist");
  const reviewText = await page.textContent("body");
  if (!reviewText.includes("parent or guardian details") || !reviewText.includes("parent or guardian consent")) errors.push("rule 8: minor not blocked at review");
  await shot("info-review-blocked-minor");
  // Go back to guardian and fill it
  await page.goto(base + "#/info/guardian");
  await page.waitForSelector("text=Parent or guardian");
  await page.fill(".field input >> nth=0", "Demo Mother");
  await page.fill(".field input >> nth=1", "Mother");
  await page.fill(".field input >> nth=2", "0712000002");
  await page.locator(".check input").check();
  await shot("info-guardian-filled");
  await next();
  await page.goto(base + "#/info/review");
  await page.waitForSelector("text=Document checklist");
  await page.waitForTimeout(300);
  await shot("info-review-ok");
  await next();
  await page.waitForSelector("text=Open your file");
  await shot("pay");
  if (!(await page.textContent("body")).includes(disc)) errors.push("disclosure missing on payment");
  await page.locator(".card .check input").check();
  if (MANUAL) {
    if (await page.getByRole("radio", { name: /Card/ }).count()) errors.push("card offered in manual mode");
    if (!(await page.textContent("body")).includes("How to pay")) errors.push("manual payment instructions missing");
    await next();
    if (!(await page.textContent("body")).includes("exactly as in the SMS")) errors.push("reference not required");
    await page.fill('input[autocapitalize="characters"]', "qk7abc1234");
    await shot("pay-manual");
    await next();
    await page.waitForSelector("text=Finance team is checking");
    await shot("pay-manual-checking");
    // Coming back to the payment page shows the status, not the form again.
    await page.goto(base + "#/pay");
    await page.waitForSelector("text=Finance team is checking");
    await staffLogin("finance@demo");
    await page.goto(base + "#/staff/payments");
    await page.waitForSelector("text=Payments to verify (1)");
    if (!(await page.textContent("main")).includes("QK7ABC1234")) errors.push("reference not shown to Finance");
    await shot("finance-verify");
    await page.getByRole("button", { name: "Confirm" }).click();
    await page.waitForSelector("text=Payments to verify (0)");
    await page.getByRole("button", { name: "Sign out" }).click();
    await page.goto(base + "#/pay/" + (await page.evaluate(() => JSON.parse(localStorage.getItem("pw:demo-state-v1")).payments.find((p) => p.providerRef === "QK7ABC1234").id)));
  } else {
    await next();
    await page.waitForSelector("text=Check your phone");
    await shot("pay-waiting");
  }
  await page.waitForSelector("text=Payment received", { timeout: 15000 });
  await shot("receipt");
  const rtext = await page.textContent("body");
  const fileNo = (rtext.match(/SA-\d{4}-\d{3,}/) || [])[0];
  console.log("file number:", fileNo);
  if (!fileNo) errors.push("no file number");
  if (!rtext.includes(disc)) errors.push("disclosure missing on receipt");
  await next();
  await page.waitForSelector("text=My file");
  await page.waitForTimeout(300);
  await shot("file");
  // Kiswahili
  await page.getByRole("button", { name: "Kiswahili" }).click();
  await page.waitForTimeout(200);
  await shot("file-sw");
  await page.goto(base);
  await page.waitForTimeout(200);
  await shot("landing-sw");

  // Staff
  await page.goto(base + "#/staff");
  await page.fill('input[type="email"]', "dri@demo");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.fill('input[inputmode="numeric"]', "123456");
  await page.getByRole("button", { name: "Verify" }).click();
  await page.waitForSelector("text=Requests");
  await shot("staff-inbox-phone");
  await ctx.close();

  const desk = await browser.newContext({ viewport: { width: 1366, height: 900 } });
  const p2 = await desk.newPage();
  p2.on("pageerror", (e) => errors.push(e.message));
  // Reuse the demo state from the phone context by copying localStorage.
  await p2.goto(base + "#/staff");
  await p2.fill('input[type="email"]', "dri@demo");
  await p2.getByRole("button", { name: "Continue" }).click();
  await p2.fill('input[inputmode="numeric"]', "123456");
  await p2.getByRole("button", { name: "Verify" }).click();
  await p2.waitForSelector("table");
  for (const s of ["inbox", "alerts", "catalogue", "professions", "slots", "settings", "content", "payments", "analytics"]) {
    await p2.goto(base + `#/staff/${s}`);
    await p2.waitForTimeout(500);
    await p2.screenshot({ path: `${SHOTS}/${String(++n).padStart(2, "0")}-staff-${s}.png`, fullPage: true });
  }
  await p2.goto(base + "#/staff/inbox");
  await p2.waitForSelector("tr.click");
  await p2.locator("tr.click").first().click();
  await p2.waitForTimeout(600);
  await p2.screenshot({ path: `${SHOTS}/${String(++n).padStart(2, "0")}-staff-file.png`, fullPage: true });
  await browser.close();
  console.log(errors.length ? "ERRORS:\n" + errors.join("\n") : "NO ERRORS");
})().catch((e) => {
  console.error("FAILED", e.message);
  process.exit(1);
});
