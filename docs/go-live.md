# Going live: runbook

TUSOME Technologies, confidential. The steps from nothing to a public site, in order. Each step says who does it. Use **Staff → Launch checklist** (Admin and DRI) to see what is still missing; it checks the app itself and records sign-off for the steps outside it.

The public build contains **no demo code**: it only talks to the live database. The demo (`npm run dev:demo`, `npm run build:demo`) is for development, training and automated tests only, and its fictional catalogue (`apps/pathways-web/supabase/dev/seed_demo.sql`) must never be loaded into a staging or production project.

## 0. TUSOME production project: what to do now

Project `veuuahbcfzwcnzmknseh` (`https://veuuahbcfzwcnzmknseh.supabase.co`) exists and is empty (checked 21 Oct 2026). In order:

1. **Supabase dashboard → Authentication → Sign In / Providers:** turn on **Allow anonymous sign-ins** (students start without an account). Keep Email on with "Confirm email". Leave Phone off until Beem is set up.
2. **Authentication → Multi-Factor:** make sure **TOTP (authenticator app)** is enabled (staff need it).
3. **GitHub → tusometechnologies/pathways → Settings → Environments → New environment `production`**, then add these secrets:

   | Secret | Value |
   |---|---|
   | `SUPABASE_PROJECT_REF` | `veuuahbcfzwcnzmknseh` |
   | `VITE_SUPABASE_URL` | `https://veuuahbcfzwcnzmknseh.supabase.co` |
   | `VITE_SUPABASE_ANON_KEY` | the **anon** key (Project Settings → API Keys → Legacy API keys); public by design |
   | `SUPABASE_ACCESS_TOKEN` | a personal access token (Supabase → Account → Access Tokens). **Secret: only in GitHub, never in chat or email.** |
   | `SUPABASE_DB_PASSWORD` | the database password (Project Settings → Database; reset it if unknown). **Secret.** |

   `PATHWAYS_APP_URL`, `VITE_TUSOME_WHATSAPP` and the three `BEEM_*` secrets can be added later; the workflow skips them until then.
4. **GitHub → Actions → Deploy → Run workflow → `production`.** It creates the tables and access rules, deploys the server functions and builds the web app (download it from the run's Artifacts).
5. **First Admin:** Authentication → Users → **Add user** (email, password, auto-confirm), then run `apps/pathways-web/supabase/first-admin.sql` in the SQL editor with that email and name. That person signs in at `<app address>/#/staff` and sets up 2-factor; everyone else is invited from **Staff**. (Supabase's built-in email only reaches a few addresses per hour, so set up SMTP before inviting the team.)
6. Check from any computer: `SUPABASE_URL=https://veuuahbcfzwcnzmknseh.supabase.co SUPABASE_ANON_KEY=<anon key> node scripts/smoke-check.mjs`. It checks the tables, that private data is not public, anonymous sign-in and the functions, without needing any secret.

**Hosting: Vercel** (connected to GitHub; `https://pathways-blue-ten.vercel.app`). Vercel builds the site itself, so it needs its own settings: Vercel → project → **Settings → Environment Variables**, add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (same values as the GitHub secrets; `VITE_TUSOME_WHATSAPP` when known) for Production and Preview, then **Deployments → Redeploy**. Without them every page shows "Site not configured". Security headers come from `vercel.json` (kept in the repository root and in `apps/pathways-web`, whichever is Vercel's Root Directory). Add `PATHWAYS_APP_URL=https://pathways-blue-ten.vercel.app` to the GitHub environment secrets and the same address in Supabase → Authentication → URL Configuration (Site URL, and `https://pathways-blue-ten.vercel.app/**` as a Redirect URL).

**Moving to the TUSOME domain** (e.g. `https://pathways.<tusome domain>`). Nothing in Vercel's Supabase variables changes. Change only the app address:
1. Vercel → Settings → Domains: add the domain (DNS record as Vercel shows), make it the primary domain so `pathways-blue-ten.vercel.app` redirects to it.
2. Supabase → Authentication → URL Configuration: Site URL = the domain; add `https://<domain>/**` to Redirect URLs (keep the vercel.app entry until the switch is finished).
3. GitHub → Environments → production: `PATHWAYS_APP_URL` = the domain; `PATHWAYS_ALLOWED_ORIGINS` = `https://<domain>,https://pathways-blue-ten.vercel.app` (both, so nothing breaks during the switch). Run **Deploy** once.
Switch before the public launch: students' saved progress and the installed app are tied to the address.

Still to come (as agreed): Beem SMS and the TUSOME domain, then the content and catalogue in section 3.

## 1. Accounts and decisions (management)

| Item | Status / decision |
|---|---|
| Supabase organisation and two projects: **staging** and **production** (region closest to Tanzania), Pro plan for backups and MFA | [TO FILL] |
| Domain for the app, e.g. `pathways.<tusome domain>` | [TO FILL] (P-O9) |
| Static host for the web app (Cloudflare Pages or Netlify read `public/_headers`) | [TO FILL] |
| Email sender (SMTP) for staff invitations | [TO FILL] |
| Beem account: API keys and approved sender ID for this service | [TO FILL] (P-O8) |
| TUSOME WhatsApp number | [TO FILL] |
| Mobile-money numbers students pay to (manual payments) | [TO FILL] |
| File period (months) and refund policy | [TO FILL] (P-O2) |
| Privacy notice reviewed by the legal adviser | [TO FILL] (P-O3) |
| How fiscal receipts are issued (accountant) | [VERIFY] (P-O4) |

## 2. Supabase project setup (engineering)

1. **Authentication → Providers:** enable Email (with confirmations), Phone (through the Beem Send-SMS hook, as in TABASAM), **Anonymous sign-ins**, and **MFA (TOTP)**. Do **not** add test OTP numbers in production.
2. **Authentication → URL configuration:** Site URL = the app address; Redirect URLs = `https://<app domain>/**`.
3. **Authentication → SMTP:** the email sender from step 1.
4. **GitHub → Settings → Environments** `staging` and `production`, each with the secrets listed at the top of `.github/workflows/deploy.yml`.
5. Run **Actions → Deploy** for staging. It runs the tests, applies the migrations, sets the function secrets, deploys the Edge Functions, and builds the web app (it fails if any demo code is in the bundle). Upload the build artifact to the host.
6. **Database → Extensions:** enable `pg_cron` and `pg_net`; store the service-role key in Vault and run `apps/pathways-web/supabase/schedule-jobs.sql` (replace `<project-ref>`).
7. Create the first Admin: either from the dashboard with `apps/pathways-web/supabase/first-admin.sql` (no secret key needed), or by invitation with `SUPABASE_URL=… SUPABASE_SERVICE_ROLE_KEY=… APP_URL=… node scripts/create-first-admin.mjs <email> "<Full name>"` once SMTP works. Keep the service-role key out of chat, email and the repository.

## 3. Content and catalogue (TUSOME staff, signed in as Admin/DRI)

1. **Staff:** invite a second Admin, the DRI, the counsellors and Finance. Tick **Can edit scholarships** for Joseph and Hamis. Everyone signs in once and sets up 2-factor.
2. **Content:** replace every [TO FILL]/[VERIFY] in disclosure, fee terms, privacy notice, FAQ, About, Services, contact details, manual payment instructions and the free-consultation text, in English and Kiswahili. Destination guides stay hidden from the public until their placeholders are gone.
3. **Matching settings:** budget bands, exchange rates with today's date, fee amount and file period, payment mode (**manual** until an aggregator is contracted), free consultation on/off.
4. **Catalogue:** universities and programmes, each with a fee source and a "last checked" date; only verified ones are shown. Scholarships by Joseph and Hamis, re-checked monthly (reminder after 30 days, hidden after 62).
5. **Consultation times:** counsellors publish times for the next two to four weeks (free first consultations and paid files use them).

## 4. Rehearsal on staging (counselling lead + Finance)

On two low-end Android phones on mobile data:

1. A student completes the journey in Kiswahili, uploads documents with the camera, and sends a mobile-money reference.
2. Finance finds the payment in the statement and confirms it in **Payments → Payments to verify**; the file opens and the SMS receipt arrives.
3. A parent books a free consultation and asks for a callback; counsellors see both.
4. A counsellor is invited, signs in with 2-factor, works the file, and is then deactivated.

Then repeat steps 2–3 on production (with real content), sign off the outside steps in the Launch checklist, and switch the domain to the production build.

## 5. After launch

- Daily: Finance confirms payments; counsellors work callbacks, free consultations and alerts.
- Monthly: Joseph and Hamis re-check scholarships; staff refresh exchange rates and fee checks.
- After the first month: review the funnel, no-shows and match quality in Analytics, and the open items in `decisions.md`.
