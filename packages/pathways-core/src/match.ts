// Matching engine (Section 4 of the build specification).
//
// Fit-based only (rule 1): inputs are the student's answers, the programme's
// verified data and staff settings. There is no commission input, and nothing
// here may be added that ranks by what TUSOME earns.
//
// Every run returns everything needed for the audit log: the inputs, each
// programme's filter outcome, every score with its factors, and what was shown.

import { estimateCost, type CostEstimate } from "./cost.ts";
import { ENTRY_FIT_SCORE, entryFit, type EntryFit } from "./eligibility.ts";
import { intakeFits } from "./intake.ts";
import type { BudgetBand, MatchSettings, MatchWeights, Programme, ScreeningAnswers, University } from "./types.ts";

export const ENGINE_VERSION = "2026.10.0";

/** Why a programme was excluded. Codes, not text: the UI translates them. */
export type ExclusionReason =
  | "not_listed" // approved_partner/fee_verified false, missing fee source or check date, or inactive
  | "field"
  | "level"
  | "destination"
  | "budget"
  | "intake"
  | "language";

export type FactorKey = keyof MatchWeights;

export interface Factor {
  key: FactorKey;
  /** 0–1 before weighting. */
  value: number;
  /** Points contributed to the 0–100 score. */
  points: number;
}

/** A plain-language reason for "Why this suits you". The UI renders it from the code. */
export interface Reason {
  code:
    | "entry_meets"
    | "entry_likely"
    | "within_budget"
    | "well_within_budget"
    | "recognition_checked"
    | "chosen_country"
    | "quality_evidence"
    | "student_support"
    | "lowest_cost";
  params?: Record<string, string | number>;
}

export interface ScoredProgramme {
  programmeId: string;
  universityId: string;
  country: University["country"];
  score: number;
  factors: Factor[];
  entryFit: EntryFit;
  cost: CostEstimate;
  /** Index of the budget band the annual cost falls in; used by the diversity rule. */
  costLevel: number | null;
  reasons: Reason[];
}

export interface MatchInput {
  answers: ScreeningAnswers;
  /** Fields of study mapped from the profession. Empty = unknown profession. */
  fields: string[];
}

export interface MatchResult {
  engineVersion: string;
  /** Up to 3 programmes, best first. */
  shown: ScoredProgramme[];
  /** Rule 5: a Tanzanian programme shown as an extra card, when it qualifies and is not already shown. */
  tanzaniaOption: ScoredProgramme | null;
  /** Every programme that passed the hard filters, best first. */
  candidates: ScoredProgramme[];
  excluded: { programmeId: string; reasons: ExclusionReason[] }[];
  /** When fewer than 3 are shown: the most common exclusion reasons among relevant programmes. */
  fewerBecause: ExclusionReason[];
  /** True when no programme serves the student's field at all (unmet demand). */
  noMatch: boolean;
  /** True when the diversity rule changed the third result. */
  diversitySwapped: boolean;
}

const bandFor = (bands: BudgetBand[], id: string) => bands.find((b) => b.id === id) ?? null;

const costLevelOf = (annual: number | null, bands: BudgetBand[]): number | null => {
  if (annual === null) return null;
  const sorted = [...bands].sort((a, b) => a.minTzs - b.minTzs);
  const i = sorted.findIndex((b) => annual >= b.minTzs && (b.maxTzs === null || annual < b.maxTzs));
  return i === -1 ? null : i;
};

/** True when a programme may be shown to students at all (rule 3). */
export const isListable = (p: Programme, u: University | undefined): boolean =>
  !!u &&
  p.active &&
  u.approvedPartner &&
  p.feeVerified &&
  !!p.feeSourceUrl &&
  !!p.feeLastChecked;

/**
 * Affordability 0–1. Within budget: from 1 (free) down to 0.5 (at the band
 * maximum). Within the tolerance above it: 0.5 down to 0. Unknown cost: 0.25.
 * The top band has no maximum, so any cost is affordable.
 */
export const affordability = (annual: number | null, band: BudgetBand | null, tolerance: number): number => {
  if (annual === null || !band) return 0.25;
  if (band.maxTzs === null) return 1;
  const ratio = annual / band.maxTzs;
  if (ratio <= 1) return 1 - 0.5 * ratio;
  if (tolerance <= 0) return 0;
  return Math.max(0, 0.5 * (1 - (ratio - 1) / tolerance));
};

const isEnglish = (language: string) => /^english\b/i.test(language.trim());

/** Hard filters. Returns all reasons, so the audit log and "why fewer" are complete. */
export const exclusionReasons = (
  p: Programme,
  u: University | undefined,
  input: MatchInput,
  settings: MatchSettings,
  today: Date,
  opts: { ignoreDestination?: boolean } = {},
): ExclusionReason[] => {
  const a = input.answers;
  const r: ExclusionReason[] = [];
  if (!isListable(p, u)) r.push("not_listed");
  if (!input.fields.includes(p.field)) r.push("field");
  if (p.level !== a.studyLevel) r.push("level");
  if (!opts.ignoreDestination && u && !a.openToAdvice && !a.destinations.includes(u.country)) r.push("destination");
  const band = bandFor(settings.budgetBands, a.budgetBandId);
  const annual = estimateCost(p, settings.rates).annualTzs;
  if (band?.maxTzs != null && annual !== null && annual > band.maxTzs * (1 + settings.budgetTolerance)) r.push("budget");
  if (!intakeFits(p.intakeMonths, a.startPref, today, settings.minLeadMonths)) r.push("intake");
  if (a.languagePref === "english_only" && !isEnglish(p.language)) r.push("language");
  return r;
};

const round1 = (x: number) => Math.round(x * 10) / 10;

export const scoreProgramme = (
  p: Programme,
  u: University,
  input: MatchInput,
  settings: MatchSettings,
): ScoredProgramme => {
  const a = input.answers;
  const cost = estimateCost(p, settings.rates);
  const band = bandFor(settings.budgetBands, a.budgetBandId);
  const fit = entryFit(p.entry, a);
  const chosen = a.destinations.includes(u.country);
  const recognised = u.recognitionStatus === "recognised" && !!u.recognitionCheckedOn;

  const values: Record<FactorKey, number> = {
    academic: ENTRY_FIT_SCORE[fit],
    affordability: affordability(cost.annualTzs, band, settings.budgetTolerance),
    recognition: recognised ? 1 : 0,
    destination: chosen ? 1 : a.openToAdvice ? 0.5 : 0,
    quality: p.qualityScore == null ? 0 : Math.min(1, Math.max(0, p.qualityScore / 100)),
    welfare: u.welfareRating == null ? 0 : Math.min(1, Math.max(0, u.welfareRating / 5)),
  };
  const w = settings.weights;
  const total = (Object.keys(values) as FactorKey[]).reduce((s, k) => s + w[k], 0) || 1;
  const factors: Factor[] = (Object.keys(values) as FactorKey[]).map((key) => ({
    key,
    value: round1(values[key] * 100) / 100,
    points: round1((w[key] * values[key] * 100) / total),
  }));
  const score = Math.round(factors.reduce((s, f) => s + f.points, 0));

  return {
    programmeId: p.id,
    universityId: u.id,
    country: u.country,
    score,
    factors,
    entryFit: fit,
    cost,
    costLevel: costLevelOf(cost.annualTzs, settings.budgetBands),
    reasons: [], // filled in by explain(), which needs the other candidates
  };
};

/**
 * "Why this suits you": the 2–3 strongest factors, in plain language. Only
 * factors that are actually positive are mentioned.
 */
export const explain = (s: ScoredProgramme, all: ScoredProgramme[], answers: ScreeningAnswers): Reason[] => {
  const out: { reason: Reason; points: number }[] = [];
  const f = (k: FactorKey) => s.factors.find((x) => x.key === k)!;
  if (s.entryFit === "meets") out.push({ reason: { code: "entry_meets" }, points: f("academic").points });
  else if (s.entryFit === "likely") out.push({ reason: { code: "entry_likely" }, points: f("academic").points * 0.8 });
  const aff = f("affordability").value;
  if (aff >= 0.7) out.push({ reason: { code: "well_within_budget" }, points: f("affordability").points });
  else if (aff >= 0.5) out.push({ reason: { code: "within_budget" }, points: f("affordability").points });
  if (f("recognition").value === 1) out.push({ reason: { code: "recognition_checked" }, points: f("recognition").points });
  if (answers.destinations.includes(s.country))
    out.push({ reason: { code: "chosen_country", params: { country: s.country } }, points: f("destination").points });
  if (f("quality").value >= 0.6) out.push({ reason: { code: "quality_evidence" }, points: f("quality").points });
  if (f("welfare").value >= 0.6) out.push({ reason: { code: "student_support" }, points: f("welfare").points });
  const costs = all.map((x) => x.cost.fullCostTzs).filter((x): x is number => x !== null);
  if (all.length > 1 && s.cost.fullCostTzs !== null && s.cost.fullCostTzs === Math.min(...costs))
    out.push({ reason: { code: "lowest_cost" }, points: 1 });
  return out
    .sort((a, b) => b.points - a.points)
    .slice(0, 3)
    .map((x) => x.reason);
};

/** Score descending; tie-breaker: lower full cost first (unknown last), then ID for a stable order. */
export const compareScored = (a: ScoredProgramme, b: ScoredProgramme): number =>
  b.score - a.score ||
  (a.cost.fullCostTzs ?? Infinity) - (b.cost.fullCostTzs ?? Infinity) ||
  (a.cost.annualTzs ?? Infinity) - (b.cost.annualTzs ?? Infinity) ||
  a.programmeId.localeCompare(b.programmeId);

/**
 * Diversity rule: if the top 3 all fall in the same cost level, replace the
 * third with the best candidate at a different cost level, provided its score
 * is within `maxDrop` points of the third.
 */
export const applyDiversity = (sorted: ScoredProgramme[], maxDrop: number): { top: ScoredProgramme[]; swapped: boolean } => {
  const top = sorted.slice(0, 3);
  if (top.length < 3) return { top, swapped: false };
  const levels = new Set(top.map((x) => x.costLevel));
  if (levels.size > 1 || top[0].costLevel === null) return { top, swapped: false };
  const alt = sorted.slice(3).find((x) => x.costLevel !== null && x.costLevel !== top[0].costLevel);
  if (!alt || top[2].score - alt.score > maxDrop) return { top, swapped: false };
  return { top: [top[0], top[1], alt], swapped: true };
};

export const runMatch = (
  input: MatchInput,
  programmes: Programme[],
  universities: University[],
  settings: MatchSettings,
  today: Date,
): MatchResult => {
  const uni = new Map(universities.map((u) => [u.id, u]));
  const excluded: MatchResult["excluded"] = [];
  const candidates: ScoredProgramme[] = [];
  const tzEligible: ScoredProgramme[] = [];

  for (const p of programmes) {
    const u = uni.get(p.universityId);
    const reasons = exclusionReasons(p, u, input, settings, today);
    if (reasons.length === 0 && u) candidates.push(scoreProgramme(p, u, input, settings));
    else excluded.push({ programmeId: p.id, reasons });
    // Rule 5: Tanzanian programmes are considered even if Tanzania was not selected.
    if (u?.country === "TZ" && reasons.length === 1 && reasons[0] === "destination") {
      const s = scoreProgramme(p, u, input, settings);
      tzEligible.push(s);
    }
  }

  candidates.sort(compareScored);
  const { top, swapped } = applyDiversity(candidates, settings.diversityMaxDrop);

  // Rule 5: a Tanzanian option that fits at least as well. "As well" is judged
  // on the factors that do not depend on the destination answer: its score
  // without the destination factor, and its affordability, compared with the
  // weakest programme shown.
  const tzAll = [...candidates.filter((c) => c.country === "TZ"), ...tzEligible].sort(compareScored);
  let tanzaniaOption: ScoredProgramme | null = null;
  if (!top.some((t) => t.country === "TZ") && tzAll.length) {
    const noDest = (s: ScoredProgramme) => s.score - (s.factors.find((f) => f.key === "destination")?.points ?? 0);
    const aff = (s: ScoredProgramme) => s.factors.find((f) => f.key === "affordability")!.value;
    const weakest = top[top.length - 1];
    const best = tzAll[0];
    if (!weakest || noDest(best) >= noDest(weakest) || aff(best) >= aff(weakest)) tanzaniaOption = best;
  }

  const pool = [...candidates, ...(tanzaniaOption && !candidates.includes(tanzaniaOption) ? [tanzaniaOption] : [])];
  for (const s of [...top, ...(tanzaniaOption ? [tanzaniaOption] : [])]) s.reasons = explain(s, pool, input.answers);

  // Why fewer than 3: count reasons among programmes in the student's field
  // that are listable (other exclusions are not informative to the student).
  let fewerBecause: ExclusionReason[] = [];
  const relevant = excluded.filter((e) => !e.reasons.includes("field") && !e.reasons.includes("not_listed"));
  if (top.length < 3 && relevant.length) {
    const counts = new Map<ExclusionReason, number>();
    for (const e of relevant) for (const r of e.reasons) counts.set(r, (counts.get(r) ?? 0) + 1);
    fewerBecause = [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([r]) => r);
  }

  const servesField = programmes.some((p) => input.fields.includes(p.field) && isListable(p, uni.get(p.universityId)));

  return {
    engineVersion: ENGINE_VERSION,
    shown: top,
    tanzaniaOption,
    candidates,
    excluded,
    fewerBecause,
    noMatch: !servesField,
    diversitySwapped: swapped,
  };
};

/**
 * Affordability gap (analytics): the student's budget band is below the
 * annual cost of every listed programme in their field, level and chosen
 * destinations. False when there is no such programme (that is a no-match).
 */
export const budgetGap = (
  input: MatchInput,
  programmes: Programme[],
  universities: University[],
  settings: MatchSettings,
): boolean => {
  const band = bandFor(settings.budgetBands, input.answers.budgetBandId);
  if (!band || band.maxTzs === null) return false;
  const uni = new Map(universities.map((u) => [u.id, u]));
  const costs = programmes
    .filter((p) => {
      const u = uni.get(p.universityId);
      return (
        isListable(p, u) &&
        input.fields.includes(p.field) &&
        p.level === input.answers.studyLevel &&
        (input.answers.openToAdvice || input.answers.destinations.includes(u!.country))
      );
    })
    .map((p) => estimateCost(p, settings.rates).annualTzs)
    .filter((x): x is number => x !== null);
  return costs.length > 0 && Math.min(...costs) > band.maxTzs;
};
