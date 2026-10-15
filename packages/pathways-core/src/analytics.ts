// Staff analytics (Section 7). Works on anonymised rows: a student ID, dates
// and categories only. Names, phone numbers and passport numbers never enter
// these functions, so they cannot reach a chart or an export.

import { toCsv } from "./csv.ts";
import type { Destination } from "./types.ts";

export const FUNNEL_STEPS = [
  "started",
  "screening_completed",
  "results_viewed",
  "option_chosen",
  "info_completed",
  "paid",
  "applied",
  "offer",
  "enrolled",
] as const;
export type FunnelStep = (typeof FUNNEL_STEPS)[number];

export interface AnalyticsRow {
  /** File number when the file is opened, otherwise a short request reference. */
  studentId: string;
  /** ISO timestamps for each funnel step reached. */
  steps: Partial<Record<FunnelStep, string>>;
  profession: string;
  fields: string[];
  level: string;
  destinations: Destination[];
  openToAdvice: boolean;
  budgetBandId: string;
  region: string;
  leadSource: string;
  counsellorId: string | null;
  intake: string | null;
  noMatch: boolean;
  /** True when the budget is below the cheapest programme in the student's field and destinations. */
  budgetGap: boolean;
  /** Which result the student chose first: 1, 2, 3, "tz" (Tanzania card) or null. */
  chosenRank: 1 | 2 | 3 | "tz" | null;
  counsellorOverride: boolean;
  payments: { amount: number; status: "pending" | "success" | "failed" | "refunded"; at: string }[];
  register: {
    pathwayAssessmentDate: string | null;
    shortlistedUniversities: string[];
    applicationDate: string | null;
    offers: string[];
    acceptedUniversity: string | null;
    visaStatus: string | null;
    consentOnFile: boolean;
  };
}

export interface Filters {
  from?: string; // YYYY-MM-DD, on the "started" date
  to?: string;
  counsellorId?: string;
  destination?: Destination;
}

export const applyFilters = (rows: AnalyticsRow[], f: Filters): AnalyticsRow[] =>
  rows.filter((r) => {
    const d = (r.steps.started ?? "").slice(0, 10);
    if (f.from && d < f.from) return false;
    if (f.to && d > f.to) return false;
    if (f.counsellorId && r.counsellorId !== f.counsellorId) return false;
    if (f.destination && !r.destinations.includes(f.destination)) return false;
    return true;
  });

export interface FunnelLine {
  step: FunnelStep;
  count: number;
  /** Share of the previous step that reached this one, 0–1 (null for the first step). */
  fromPrevious: number | null;
  /** Share of starters, 0–1. */
  fromStart: number;
}

export const funnel = (rows: AnalyticsRow[]): FunnelLine[] => {
  const counts = FUNNEL_STEPS.map((s) => rows.filter((r) => !!r.steps[s]).length);
  return FUNNEL_STEPS.map((step, i) => ({
    step,
    count: counts[i],
    fromPrevious: i === 0 ? null : counts[i - 1] ? counts[i] / counts[i - 1] : 0,
    fromStart: counts[0] ? counts[i] / counts[0] : 0,
  }));
};

/** Funnel per month (by the "started" date), oldest first. */
export const funnelByMonth = (rows: AnalyticsRow[]): { month: string; lines: FunnelLine[] }[] => {
  const months = new Map<string, AnalyticsRow[]>();
  for (const r of rows) {
    const m = (r.steps.started ?? "").slice(0, 7);
    if (!m) continue;
    months.set(m, [...(months.get(m) ?? []), r]);
  }
  return [...months.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([month, rs]) => ({ month, lines: funnel(rs) }));
};

export type DemandKey = "profession" | "field" | "level" | "destination" | "budgetBandId" | "region" | "leadSource";

/** Requests counted by a category, most frequent first. Multi-valued keys count once per value. */
export const demandBy = (rows: AnalyticsRow[], key: DemandKey): { value: string; count: number }[] => {
  const c = new Map<string, number>();
  const add = (v: string) => c.set(v || "(not given)", (c.get(v || "(not given)") ?? 0) + 1);
  for (const r of rows) {
    if (key === "field") (r.fields.length ? r.fields : [""]).forEach(add);
    else if (key === "destination") (r.openToAdvice ? [...r.destinations, "open" as Destination] : r.destinations).forEach(add);
    else add(r[key]);
  }
  return [...c.entries()].map(([value, count]) => ({ value, count })).sort((a, b) => b.count - a.count || a.value.localeCompare(b.value));
};

export const unmetDemand = (rows: AnalyticsRow[]) => demandBy(rows.filter((r) => r.noMatch), "profession");

/** Share of students with a budget gap, by field or destination. */
export const affordabilityGap = (rows: AnalyticsRow[], by: "field" | "destination") => {
  const groups = new Map<string, { total: number; gap: number }>();
  for (const r of rows.filter((x) => !x.noMatch)) {
    const keys = by === "field" ? r.fields : r.destinations;
    for (const k of keys) {
      const g = groups.get(k) ?? { total: 0, gap: 0 };
      g.total++;
      if (r.budgetGap) g.gap++;
      groups.set(k, g);
    }
  }
  return [...groups.entries()]
    .map(([value, g]) => ({ value, total: g.total, gap: g.gap, share: g.total ? g.gap / g.total : 0 }))
    .sort((a, b) => b.share - a.share || b.total - a.total);
};

export const matchQuality = (rows: AnalyticsRow[]) => {
  const chosen = rows.filter((r) => r.chosenRank !== null);
  const n = (k: AnalyticsRow["chosenRank"]) => chosen.filter((r) => r.chosenRank === k).length;
  return {
    chose: chosen.length,
    option1: n(1),
    option2: n(2),
    option3: n(3),
    tanzania: n("tz"),
    overrides: rows.filter((r) => r.counsellorOverride).length,
  };
};

export const revenue = (rows: AnalyticsRow[]) => {
  const all = rows.flatMap((r) => r.payments);
  const sum = (s: string) => all.filter((p) => p.status === s).reduce((t, p) => t + p.amount, 0);
  const count = (s: string) => all.filter((p) => p.status === s).length;
  return {
    received: sum("success"),
    receivedCount: count("success"),
    pending: sum("pending"),
    pendingCount: count("pending"),
    refunded: sum("refunded"),
    refundedCount: count("refunded"),
  };
};

/** Columns of TUSOME's Lead & Student Register. No names or passport numbers. */
export const REGISTER_COLUMNS = [
  "Student ID",
  "Date of enquiry",
  "Source of lead",
  "Region",
  "Programme interest",
  "Pathway assessment date",
  "Shortlisted universities",
  "Application date",
  "Offers",
  "Accepted university",
  "Visa status",
  "Consent on file",
];

export const registerCsv = (rows: AnalyticsRow[]): string =>
  toCsv(
    REGISTER_COLUMNS,
    rows.map((r) => [
      r.studentId,
      (r.steps.started ?? "").slice(0, 10),
      r.leadSource,
      r.region,
      [r.profession, r.level].filter(Boolean).join(" / "),
      r.register.pathwayAssessmentDate,
      r.register.shortlistedUniversities.join("; "),
      r.register.applicationDate,
      r.register.offers.join("; "),
      r.register.acceptedUniversity,
      r.register.visaStatus,
      r.register.consentOnFile ? "Yes" : "No",
    ]),
  );

/** Funnel export for the CSV button on the analytics page. */
export const funnelCsv = (rows: AnalyticsRow[]): string =>
  toCsv(
    ["Month", ...FUNNEL_STEPS],
    funnelByMonth(rows).map(({ month, lines }) => [month, ...lines.map((l) => l.count)]),
  );
