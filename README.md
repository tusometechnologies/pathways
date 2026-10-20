# TUSOME Study Abroad Pathways

TUSOME Technologies, confidential. Career guidance first: students enter the profession they want, answer about 10 questions, see up to 3 verified programmes (in India, Poland, Italy, Turkey, Malaysia, or a Tanzanian option where it fits as well), choose, complete their offer-letter details and pay a TZS 50,000 file-opening fee. Staff manage requests, the catalogue, settings, content, payments and analytics.

| Path | What it is |
|---|---|
| `packages/pathways-core` | Matching engine and rules (pure TypeScript, unit-tested). |
| `apps/pathways-web` | Mobile-first bilingual PWA (React + Vite), Supabase schema, access tests and Edge Functions. |
| `docs/architecture.md` | How it works, how each rule is enforced, local and live setup. |
| `docs/go-live.md` | Runbook from an empty Supabase project to the public site. |
| `docs/decisions.md` | Decision log and open items ([TO FILL] / [VERIFY]) before launch. |

```bash
npm install
npm run dev        # live mode: needs apps/pathways-web/.env (see .env.example)
npm run dev:demo   # demo mode for development and training: fictional data in the browser, no money moves
npm test           # core + app tests
npm run typecheck
```

Requires Node 20 or later. Database tests: `PGDATABASE=<scratch_db> npm run test:db` on Postgres 15+.

**Status:** ready for a staging deployment. Public builds contain no demo code. Tested end to end on a 360 px phone viewport and against a local Supabase stack; not yet run on a hosted Supabase project or with real SMS. Payments are manual (Finance confirms mobile-money references) until an aggregator is contracted. See `docs/go-live.md` and `docs/decisions.md`.
