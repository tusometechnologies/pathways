import type { BudgetBand, MatchSettings, MatchWeights } from "./types.ts";

/** Default matching weights from the build specification (sum 100). Staff can change them. */
export const DEFAULT_WEIGHTS: MatchWeights = {
  academic: 30,
  affordability: 25,
  recognition: 15,
  destination: 10,
  quality: 10,
  welfare: 10,
};

/**
 * Default budget bands per year (tuition + living), in TZS. Placeholders for
 * management to confirm; staff can edit them in Matching settings.
 */
export const DEFAULT_BUDGET_BANDS: BudgetBand[] = [
  { id: "b1", minTzs: 0, maxTzs: 10_000_000 },
  { id: "b2", minTzs: 10_000_000, maxTzs: 20_000_000 },
  { id: "b3", minTzs: 20_000_000, maxTzs: 30_000_000 },
  { id: "b4", minTzs: 30_000_000, maxTzs: 45_000_000 },
  { id: "b5", minTzs: 45_000_000, maxTzs: 60_000_000 },
  { id: "b6", minTzs: 60_000_000, maxTzs: null },
];

export const DEFAULT_SETTINGS: MatchSettings = {
  weights: DEFAULT_WEIGHTS,
  budgetTolerance: 0.1,
  minLeadMonths: 3,
  diversityMaxDrop: 10,
  budgetBands: DEFAULT_BUDGET_BANDS,
  rates: [],
};

/** Rejects settings the engine cannot use, with a reason staff can act on. */
export const validateSettings = (s: MatchSettings): string[] => {
  const errors: string[] = [];
  const w = Object.values(s.weights);
  if (w.some((x) => !Number.isFinite(x) || x < 0)) errors.push("Weights must be zero or more.");
  if (w.reduce((a, b) => a + b, 0) <= 0) errors.push("At least one weight must be above zero.");
  if (!(s.budgetTolerance >= 0 && s.budgetTolerance <= 1)) errors.push("Budget tolerance must be between 0% and 100%.");
  if (!(s.minLeadMonths >= 0 && s.minLeadMonths <= 12)) errors.push("Lead time must be 0–12 months.");
  const bands = [...s.budgetBands].sort((a, b) => a.minTzs - b.minTzs);
  if (!bands.length) errors.push("At least one budget band is needed.");
  bands.forEach((b, i) => {
    if (b.maxTzs !== null && b.maxTzs <= b.minTzs) errors.push(`Band ${b.id}: maximum must be above minimum.`);
    if (b.maxTzs === null && i !== bands.length - 1) errors.push(`Band ${b.id}: only the top band can have no maximum.`);
  });
  if (new Set(s.budgetBands.map((b) => b.id)).size !== s.budgetBands.length) errors.push("Band IDs must be unique.");
  for (const r of s.rates) {
    if (!(r.tzsPerUnit > 0)) errors.push(`Rate for ${r.currency} must be above zero.`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(r.asOf)) errors.push(`Rate for ${r.currency} needs a date (YYYY-MM-DD).`);
  }
  return errors;
};
