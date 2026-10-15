export const STAGES = [
  "enquiry",
  "pathway_assessment",
  "shortlist",
  "file_opened",
  "applied",
  "offer_received",
  "accepted_deposit",
  "visa",
  "pre_departure",
  "arrived",
  "closed",
] as const;
export type Stage = (typeof STAGES)[number];

/**
 * The student-facing pipeline (Screen 7). "File opened" sits between
 * Shortlist and Applied: it is set by a successful payment. "Closed" covers
 * withdrawn, refunded or expired files and is not shown as a step.
 */
export const PIPELINE: Stage[] = STAGES.filter((s) => s !== "closed");

export const stageIndex = (s: Stage) => PIPELINE.indexOf(s);

/** File numbers SA-YYYY-NNN; the number grows past 999 rather than wrapping. */
export const formatFileNumber = (year: number, seq: number): string =>
  `SA-${year}-${String(seq).padStart(3, "0")}`;

export const parseFileNumber = (s: string): { year: number; seq: number } | null => {
  const m = /^SA-(\d{4})-(\d{3,})$/.exec(s.trim().toUpperCase());
  return m ? { year: +m[1], seq: +m[2] } : null;
};
