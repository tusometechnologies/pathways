# Study Abroad Pathways: architecture and setup

TUSOME Technologies, confidential. A mobile-first, bilingual (English/Kiswahili) web app: students enter the profession they want, answer about 10 questions, see up to 3 verified programmes (plus a Tanzanian option where it fits as well), choose, complete their offer-letter details and pay a TZS 50,000 file-opening fee. Staff manage requests, the catalogue, settings, content, payments and analytics.

Decisions and open items: [decisions.md](decisions.md).

## Layout

| Path | What it is |
|---|---|
| `packages/pathways-core` | Matching engine, eligibility, cost, readiness (incl. under-18 rule), CSV import/export, anonymised analytics and register export. Pure TypeScript, unit-tested; used by the web app and the Edge Functions. |
| `apps/pathways-web/src` | React + TypeScript (Vite) PWA. `student/` = Screens 0–7, `staff/` = dashboard, `backend/` = demo and live (Supabase) implementations of one interface. |
| `apps/pathways-web/supabase/migrations` | Schema with row-level security, seed (settings, content, professions; no catalogue), storage bucket. |
| `apps/pathways-web/supabase/tests` | Access-rule tests on plain Postgres (114 checks; `npm run test:db`). |
| `apps/pathways-web/supabase/functions` | `match`, `pay`, `payment-webhook`, `doc-url`, `notify-dispatch`, `staff-admin` (invitations). |

## How the rules are enforced

| Rule | Where |
|---|---|
| 1 Fit-based, no commission | No commission field in any type, table or CSV; tests in `match.test.ts` and `access_test.sql`. |
| 2 No guarantees or pressure | Copy only; no countdowns or scarcity; test in `test/i18n.test.ts`; no-guarantee acknowledgement before Screen 5. |
| 3 Verified data only | `isListable()` in the engine; `listed_programmes` view is the only programme data students can read; DB checks require a source and date for verified fees. |
| 4 Full cost | `estimateCost()`; full cost shown only when every component is entered. |
| 5 Tanzania option | `runMatch()` → `tanzaniaOption`. |
| 6 Disclosure | Editable content; shown on landing, results, payment, receipt and footer. |
| 7 Data protection | Store consent first; separate share consent; insert-only consent log with text version; passports visible only to student, assigned counsellor, DRI, Admin; data download and deletion request. |
| 8 Under 18 | `missingItems()` in the app and `payment_blockers()` + trigger in the database. |

## Run it

```bash
npm install
npm run dev -w @tusome/pathways-web       # demo mode: fictional DEMO data in the browser
```

Demo staff sign-in: `#/staff`, e.g. `dri@demo`, any password, code `123456`. Demo payments: phone ending 1 fails, 2 stays pending, others succeed.

Tests: `npm test` (core and app), `npm run test:db` (database), the demo phone walkthrough `apps/pathways-web/test/walkthrough.cjs` and the live walkthrough against a local Supabase stack `apps/pathways-web/test/live-walkthrough.cjs`.

Live walkthroughs: `test/live-walkthrough.cjs` (student journey) and `test/live-staff.cjs` (invite → email → password → 2-factor → deactivate). Local Supabase: `cd apps/pathways-web && npx supabase start`, then load `supabase/dev/seed_demo.sql` (DEMO catalogue, never in production). The test phone numbers 255712345670–2 receive code 123456 locally (`supabase/config.toml`).

## Go live (staging first)

1. Create a Supabase project (separate from TABASAM). Run the migrations in `apps/pathways-web/supabase/migrations`. Enable anonymous sign-ins, phone auth (Send SMS hook through Beem, as for TABASAM), email OTP, and TOTP MFA.
2. Create the **first Admin** once (the only step that needs the service key): create their login in the Supabase dashboard (Authentication → Users → Add user) and insert a row into `public.staff` with role `admin`. Every other staff member is then invited from the dashboard (**Staff** tab, Admin only). Add `https://<app domain>/**` to Authentication → URL Configuration → Redirect URLs so invitation links work, and set up the project's email sender (SMTP) [TO FILL].
3. Deploy the functions (`payment-webhook` and `notify-dispatch` with `--no-verify-jwt`; `staff-admin` with the default JWT check). Secrets: `PAYMENTS_PROVIDER=sandbox`, `PAYMENTS_SANDBOX_SECRET`, `BEEM_API_KEY`, `BEEM_SECRET_KEY`, `BEEM_SENDER_ID`, `PATHWAYS_APP_URL`, `PATHWAYS_ALLOWED_ORIGIN`.
4. Schedule with pg_cron: `alert_stale_payments()` every 10 minutes, `queue_consultation_reminders()` hourly, `purge_abandoned()` monthly, and a call to `notify-dispatch` every minute.
5. Build the web app with `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_TUSOME_WHATSAPP` (and `VITE_PAYMENTS_SANDBOX=1` on staging) and host `dist/` on any static host with HTTPS.
6. Staff enter and verify the catalogue, exchange rates, fee terms and privacy notice; close the open items in decisions.md; run the acceptance checks (Section 12 of the build prompt) on real phones.

## Staff management

Admins manage staff from the **Staff** tab: invite by email with a role, change roles, deactivate and reactivate, resend an invitation (or a password-reset link once accepted). The page shows last sign-in, whether 2-factor is set up, and open files per person, and warns when an inactive person still holds open files.

- Invitations go through the `staff-admin` Edge Function, which checks that the caller is an active Admin with a 2-factor session before using the service key.
- The invitee follows the email link, chooses a password (at least 10 characters with letters and numbers), signs in and sets up an authenticator app.
- The database keeps at least one active Admin; nobody can change their own role or deactivate themselves from the page.
- Deactivation removes access at once (every access rule checks `active`). People are deactivated, never deleted, so the audit log keeps who did what.

## Public pages

Anyone can open these without starting a request (menu in the top bar; links in the footer):

| Page | What it shows | Where the content comes from |
|---|---|---|
| `#/programmes` (and `#/programmes/<country>`) | All listed programmes with filters (country, level, field) and side-by-side comparison of up to 3. | `listed_programmes` only: approved, fee-verified, with source and check date. Same cost rules as the results cards. |
| `#/destinations`, `#/destinations/<country>` | One guide per destination. A facts box (number of verified programmes, tuition range, levels, fields, oldest fee-check date) plus a guide text. | Facts are computed from the catalogue (`src/public/facts.ts`); no typed-in statistics. Guide text is staff content `dest.<country>.guide`, seeded with [TO FILL]/[VERIFY] placeholders. |
| `#/about`, `#/services` | Who we are, how we work, mission, values, commitment; what the service covers. | Staff content `about`, `services` (EN/SW). |
| `#/scholarships` | Verified scholarships (source, check date, deadline not passed), filterable by country and level. Matching ones (level, field, chosen countries) also appear on the student's results. | `listed_scholarships` view; staff enter them in **Catalogue → Scholarships**. Nothing promised; providers decide. |
| `#/book` | Free first consultation: choose a time, give name and phone, confirm. One per phone number; an SMS confirmation is queued. | Uses the same consultation times as paid files (`free_slots` view, at least 2 hours and at most 30 days ahead, no counsellor names). Switch on/off and length in **Matching settings**; bookings and outcomes in **Consultation times**. |
| Footer contact | Office, phone, email, hours. | Staff content `contact` [TO FILL]. |
| "Need help?" button | WhatsApp with a pre-filled message, call, or a callback request (name, phone, best time, topic, consent). | Callback requests go to `callback_requests` (max 3 per number per day) and raise a staff alert; staff work them in **Staff → Callbacks**. |

Structure and ideas were adapted from TUSOME's earlier study-abroad site; all wording is TUSOME Pathways content, and its statistics, testimonials and urgency messages were deliberately not carried over (rules 2 and 3).
