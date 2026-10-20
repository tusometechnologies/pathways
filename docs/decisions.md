# Study Abroad Pathways: decision log and open items

TUSOME Technologies, confidential. Built from the internal build prompt v0.1 (15 October 2026, DRI: Joseph). Add new entries at the end; never rewrite old ones.

## Decisions made while building (engineering defaults: confirm or reverse)

| # | Date | Decision | Why | Status |
|---|---|---|---|---|
| P-D1 | 2026-10-15 | **A separate product with its own Supabase project**, not sharing data with TABASAM. First built inside the TABASAM repository, then moved to its own repository `tusometechnologies/pathways` on 2026-10-15 at management's request. | Same stack and conventions as TABASAM; no shared data. | Confirmed (own repository) |
| P-D2 | 2026-10-15 | **Commission is not stored anywhere in this system.** No column, field or CSV import column; imports containing one are rejected. Tests check the schema and the engine. | Rule 1. Commission tracking for finance belongs in the accounting system or a separate contract register, never in the matching data. | Implemented |
| P-D3 | 2026-10-15 | **Consent to store answers is asked on the first screen**, before any answer is saved (the prompt placed it just before results). | Rule 7 says consent before collecting data; answers are saved from the first question. | Implemented |
| P-D4 | 2026-10-15 | **Students start anonymously** (Supabase anonymous sign-in) and link a phone (SMS code) or email so they can return; returning on another phone uses a one-time code. | "No login needed to start" plus "phone OTP or email link". | Implemented; needs live testing |
| P-D5 | 2026-10-15 | **Matching rules where the prompt was silent:** annual cost = tuition + accommodation + living + insurance (one-time fees and visa/travel excluded from the yearly budget comparison); "next intake" = within 9 months, "within 12 months" = within 12, both needing at least 3 months to apply (staff-editable); entry fit Meets/Likely/Check scores 1/0.6/0.3; affordability runs from 1 (free) to 0.5 at the band maximum and 0 at the tolerance limit; unknown cost scores 0.25. | Needed to make the engine explainable and testable. All in `packages/pathways-core/src/match.ts`. | Review with DRI |
| P-D6 | 2026-10-15 | **Tanzania option (rule 5)**: a Tanzanian programme that passes every filter except destination is added when its score without the destination factor, or its affordability, is at least that of the weakest result shown (or when nothing else is shown). | "Fits at least as well" defined on factors that do not depend on whether the student ticked Tanzania. | Review with DRI |
| P-D7 | 2026-10-15 | **Default budget bands** (TZS/year): <10M, 10–20M, 20–30M, 30–45M, 45–60M, >60M. | Placeholders; staff can edit them. | Needs management decision |
| P-D8 | 2026-10-15 | **Staff dashboard is English only**; the whole student journey is English and Kiswahili, and staff can override any interface string per language. | Staff are TUSOME employees; halves the translation load. The acceptance check "every screen works in EN and SW" is met for students only. | Confirm |
| P-D9 | 2026-10-15 | **Documents can be "to follow"** and the file can still be paid for; the counsellor follows up. Statement (150–400 words), guardian (under 18), share consent and fee terms are hard requirements. | Students often lack a passport or certificate at first contact. | Confirm |
| P-D10 | 2026-10-15 | **Portal receipt is a payment acknowledgement**, numbered `TSR-YYYY-NNNNN`, not a fiscal receipt. | TRA EFD/VFD rules require a fiscal device or VFD integration. | See P-O4 |
| P-D11 | 2026-10-15 | **File numbers `SA-YYYY-NNN` continue past 999** (SA-2026-1000) rather than wrapping. Numbers are issued in the database only on a confirmed payment. | Avoids duplicates and gaps from failed payments. | Implemented |
| P-D12 | 2026-10-15 | **Staff need password + authenticator app (TOTP)**; every staff access rule in the database also requires a 2-factor session (`aal2`). | Section 8. | Implemented |
| P-D13 | 2026-10-15 | **Accessible colours:** brand purple `#935DFB` and blue `#1CA8FF` are used as gradient accents; text and buttons use a darker purple `#6236D6`. | `#935DFB` on white is below the WCAG AA 4.5:1 ratio for normal text. | Confirm with brand owner |
| P-D14 | 2026-10-15 | **Admins manage staff in the dashboard** (invite, change role, deactivate/reactivate, resend). Only Admins, not the DRI. At least one active Admin always; no one changes their own role or deactivates themselves. Staff are deactivated, never deleted. | Requested by management; keeps access changes auditable and prevents lock-out. | Implemented; tested live on a local stack |
| P-D15 | 2026-10-20 | **Public pages adapted from TUSOME's earlier site**: programme browsing with compare, destination guides, About and Services, a help button with WhatsApp/call/callback request. No statistics, testimonials or deadline messages: public figures are computed from the verified catalogue and show their check date. | Requested by management; keeps rules 2 and 3 on every public page. | Implemented |
| P-D16 | 2026-10-20 | **Callback requests need consent and are limited to 3 per phone number per day.** Any counsellor can take one; the first person to change its status is recorded. | Data protection and spam control without an account or CAPTCHA. | Implemented |
| P-D17 | 2026-10-21 | **Free first consultation** (30 minutes, one per phone number), booked on the public site without an account, using the same consultation times as paid files. On by default; Admin/DRI can switch it off or change the length. | Approved by management on 2026-10-20 to lower the barrier for first-time families. | Implemented |
| P-D18 | 2026-10-21 | **Scholarships listing**: shown only when verified with a source and check date, and before the deadline. Deadlines shown as dates, never as countdowns (rule 2). Matching scholarships are suggested on the results screen. | Families ask about funding first. | Implemented; needs a data owner (P-O14) |

## Open items before launch

`[TO FILL]` = TUSOME must supply; `[VERIFY]` = confirm with an official source, lawyer or accountant.

| # | Item | Owner | Where it lives |
|---|---|---|---|
| P-O1 | **Payment aggregator** [TO FILL/VERIFY]: Selcom, AzamPay, Pesapal or DPO — contract, fees, settlement, USSD-push support for M-Pesa, Mixx by Yas, Airtel Money, HaloPesa, card. Then implement the provider adapter. Sandbox only until then. | Management + engineering | `supabase/functions/_shared/payments.ts`, `pay`, `payment-webhook` |
| P-O2 | **Fee validity period** [TO FILL] (e.g. 12 months or one intake cycle) and **refund policy** [TO FILL]. | Management | Staff → Matching settings (validity), Content → Fee terms |
| P-O3 | **Privacy notice** [TO FILL with legal adviser] and PDPA 2022 requirements [VERIFY]: registration as data controller/processor, cross-border transfer of documents to universities abroad, retention periods for paid files and payments, deletion rules. | Legal adviser | Content → Privacy notice; Settings → retention |
| P-O4 | **TRA EFD/VFD receipt requirements** [VERIFY with TUSOME accountant]; TUSOME TIN/VRN and address on the receipt [TO FILL]. | Accountant | `src/student/Pay.tsx` (Receipt) |
| P-O5 | **Regulated professions and registration notices** per profession [VERIFY with the councils, e.g. medical, nursing, pharmacy, engineering, architecture, legal]. | Counselling lead | Staff → Professions; Content → regulated notice |
| P-O6 | **Kiswahili review** of all interface strings and default content (drafted by engineering). | Content team | `src/i18n/sw.ts`, Content page |
| P-O7 | **Catalogue**: universities and programmes, each verified with fee source and check date; recognition checks (e.g. TCU/NACTVET) with date and source; exchange rates with source and date [TO FILL]. The catalogue starts empty in production. | Partnerships + counselling | Staff → Catalogue, Matching settings |
| P-O8 | **WhatsApp Business API and email providers** [TO FILL]. Email is also needed for staff invitations (Supabase SMTP settings). SMS goes through Beem; confirm the sender ID for this service with Beem [VERIFY]. | Management | `notify-dispatch` |
| P-O9 | **Domain** [TO FILL]: the prompt says a subdomain of `tusome.africa`; staff email uses `tusome.ac.tz`. Confirm which domain TUSOME owns for this service. | Management | Hosting |
| P-O13 | **Public page content** [TO FILL]: contact details (footer), the six destination guides (visa and living notes must be checked with embassies/official sources), and review of the About and Services texts. | Counselling lead + management | Staff → Content |
| P-O14 | **Scholarship data owner** [TO FILL]: who enters and re-checks scholarships (suggested: the DRI, monthly), and from which official sources. The listing stays empty until then. | Management | Catalogue → Scholarships |
| P-O15 | **Consultation times for free sessions**: counsellors need to publish enough times to meet demand; review no-show rates after the first month and adjust (e.g. confirm by SMS the day before). | Counselling lead | Consultation times |
| P-O10 | **Logo** [TO FILL]: upload the official TUSOME logo; a gradient "T" placeholder is used. | Brand | `public/`, top bar |
| P-O11 | **Live tests**: migrations, storage policies and Edge Functions start on a local Supabase stack (CLI 2.121, Postgres 17), and live matching returns results. Still to do: the full live walkthrough, a hosted staging project, real SMS/OTP, a Lighthouse run on a throttled device, and a real provider's payment sandbox. | Engineering | `apps/pathways-web/test/live-walkthrough.cjs` |
| P-O12 | ~~Edge Functions importing the core package from outside `supabase/`~~ Works with Supabase CLI 2.121 (checked on a local stack, 2026-10-15). Fallback if a later version refuses: `npm run functions:prepare`. | – | – |

## Points in the build prompt that need a management decision

1. **Commission and trust.** The disclosure is good practice. To make "commission does not change recommendations" auditable, keep commission terms in the contract register, and periodically compare which options students choose with which programmes pay commission (an analysis run outside this system).
2. **Paying before review.** The fee is taken before a counsellor has checked documents or eligibility. The refund policy (P-O2) should cover cases where TUSOME later finds no realistic application.
3. **"Approved partner" for Tanzanian programmes.** Rule 3 requires `approved_partner = true` for every listed programme, including Tanzanian ones that pay no commission. The flag is used as "approved for listing" (P-D2). Consider renaming it when the schema is next changed.
4. **Evidence of fit.** The weights (30/25/15/10/10/10) are a reasonable starting point but untested. Review match quality (Analytics → Match quality, counsellor overrides) after the first 50–100 files and adjust.
5. **Field-of-study codes** are the link between professions and programmes. Agree a fixed list (e.g. based on ISCED-F) before the catalogue grows, so codes stay consistent.
