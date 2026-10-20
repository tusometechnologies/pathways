# Going live: runbook

TUSOME Technologies, confidential. The steps from nothing to a public site, in order. Each step says who does it. Use **Staff → Launch checklist** (Admin and DRI) to see what is still missing; it checks the app itself and records sign-off for the steps outside it.

The public build contains **no demo code**: it only talks to the live database. The demo (`npm run dev:demo`, `npm run build:demo`) is for development, training and automated tests only, and its fictional catalogue (`apps/pathways-web/supabase/dev/seed_demo.sql`) must never be loaded into a staging or production project.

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
7. Create the first Admin: `SUPABASE_URL=… SUPABASE_SERVICE_ROLE_KEY=… APP_URL=… node scripts/create-first-admin.mjs <email> "<Full name>"`. Keep the service-role key out of chat, email and the repository.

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
