# TUSOME Study Abroad Pathways

TUSOME Technologies, confidential. Career guidance first: students enter the profession they want, answer about 10 questions, see up to 3 verified programmes (in India, Poland, Italy, Turkey, Malaysia, or a Tanzanian option where it fits as well), choose, complete their offer-letter details and pay a TZS 50,000 file-opening fee. Staff manage requests, the catalogue, settings, content, payments and analytics.

| Path | What it is |
|---|---|
| `packages/pathways-core` | Matching engine and rules (pure TypeScript, unit-tested). |
| `apps/pathways-web` | Mobile-first bilingual PWA (React + Vite), Supabase schema, access tests and Edge Functions. |
| `docs/architecture.md` | How it works, how each rule is enforced, local and live setup. |
| `docs/decisions.md` | Decision log and open items ([TO FILL] / [VERIFY]) before launch. |

```bash
npm install
npm run dev        # demo mode: fictional DEMO data in the browser, no money moves
npm test           # core + app tests
npm run typecheck
```

Requires Node 20 or later. Database tests: `PGDATABASE=<scratch_db> npm run test:db` on Postgres 15+.

**Status:** demo journey tested end to end on a 360 px phone viewport; database rules tested; Edge Functions and migrations start on a local Supabase stack. Not yet run against a hosted Supabase project, real SMS, or a contracted payment provider. See `docs/decisions.md`.
