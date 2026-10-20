// Scholarships a student may be able to apply for. Advisory only: providers
// decide, awards are competitive, and nothing here is a promise (rule 2).

import type { Destination, ScreeningAnswers, StudyLevel } from "./types.ts";

export const COVERAGE = ["full", "tuition", "partial", "living", "other"] as const;
export type Coverage = (typeof COVERAGE)[number];

export interface Scholarship {
  id: string;
  name: string;
  provider: string;
  /** A destination, or "ANY" when not tied to one country. */
  country: Destination | "ANY";
  /** Empty = any level. */
  levels: StudyLevel[];
  /** Field-of-study codes; empty = any field. */
  fields: string[];
  coverage: Coverage;
  amountText: string;
  eligibilitySummary: string;
  /** YYYY-MM-DD, or null when rolling / not announced. */
  deadline: string | null;
  applicationUrl: string | null;
  sourceUrl: string | null;
  lastChecked: string | null;
  isDemo?: boolean;
}

const COVERAGE_RANK: Record<Coverage, number> = { full: 0, tuition: 1, living: 2, partial: 3, other: 4 };

/**
 * Listed scholarships relevant to the student's level, field(s) and chosen
 * countries (all countries when "Open to advice"), with deadlines not yet
 * passed. Soonest deadline first (rolling ones last), then fuller coverage.
 */
export const relevantScholarships = (
  answers: Pick<ScreeningAnswers, "studyLevel" | "destinations" | "openToAdvice">,
  fields: string[],
  list: Scholarship[],
  today: Date,
): Scholarship[] => {
  const day = today.toISOString().slice(0, 10);
  return list
    .filter(
      (s) =>
        (s.country === "ANY" || answers.openToAdvice || answers.destinations.includes(s.country)) &&
        (s.levels.length === 0 || s.levels.includes(answers.studyLevel)) &&
        (s.fields.length === 0 || s.fields.some((f) => fields.includes(f))) &&
        (s.deadline === null || s.deadline >= day),
    )
    .sort(
      (a, b) =>
        (a.deadline ?? "9999").localeCompare(b.deadline ?? "9999") ||
        COVERAGE_RANK[a.coverage] - COVERAGE_RANK[b.coverage] ||
        a.name.localeCompare(b.name),
    );
};

export const scholarshipFromRow = (r: Record<string, unknown>): Scholarship => ({
  id: String(r.id),
  name: String(r.name),
  provider: String(r.provider ?? ""),
  country: r.country as Scholarship["country"],
  levels: (r.levels as StudyLevel[]) ?? [],
  fields: (r.fields as string[]) ?? [],
  coverage: r.coverage as Coverage,
  amountText: String(r.amount_text ?? ""),
  eligibilitySummary: String(r.eligibility_summary ?? ""),
  deadline: (r.deadline as string) ?? null,
  applicationUrl: (r.application_url as string) ?? null,
  sourceUrl: (r.source_url as string) ?? null,
  lastChecked: (r.last_checked as string) ?? null,
  isDemo: !!r.is_demo,
});

export const scholarshipToRow = (s: Scholarship & { verified: boolean; active: boolean }): Record<string, unknown> => ({
  ...(s.id ? { id: s.id } : {}),
  name: s.name,
  provider: s.provider,
  country: s.country,
  levels: s.levels,
  fields: s.fields,
  coverage: s.coverage,
  amount_text: s.amountText,
  eligibility_summary: s.eligibilitySummary,
  deadline: s.deadline,
  application_url: s.applicationUrl,
  source_url: s.sourceUrl,
  last_checked: s.lastChecked,
  verified: s.verified,
  active: s.active,
});
