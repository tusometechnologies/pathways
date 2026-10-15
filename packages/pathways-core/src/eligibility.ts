import type { EntryRequirements, ScreeningAnswers } from "./types.ts";

/** Meets / Likely / Check with counsellor, as shown on each result card. */
export type EntryFit = "meets" | "likely" | "check";

export const ENTRY_FIT_SCORE: Record<EntryFit, number> = { meets: 1, likely: 0.6, check: 0.3 };

const norm = (s: string) => s.trim().toLowerCase();

/**
 * Compares the student's answers with a programme's entry requirements. The
 * result is advisory: admission is always decided by the university.
 * - meets: every stated requirement is met with known results;
 * - likely: nothing contradicts the requirements, but results are pending or
 *   the programme states no structured requirements;
 * - check: a requirement appears not to be met, or cannot be judged.
 */
export const entryFit = (req: EntryRequirements, a: ScreeningAnswers): EntryFit => {
  const structured =
    req.acceptedPriorLevels.length > 0 || req.maxAcseeDivision != null || (req.requiredSubjects?.length ?? 0) > 0;
  if (!structured) return "likely";

  if (req.acceptedPriorLevels.length && !req.acceptedPriorLevels.includes(a.educationLevel)) return "check";

  const subjects = a.subjects.map(norm);
  const missing = (req.requiredSubjects ?? []).filter((s) => !subjects.some((x) => x.includes(norm(s))));

  if (a.resultsPending) return missing.length && subjects.length ? "check" : "likely";

  if (req.maxAcseeDivision != null) {
    if (a.educationLevel === "acsee") {
      if (a.acseeDivision == null) return "likely";
      if (a.acseeDivision > req.maxAcseeDivision) return "check";
    }
  }
  if (missing.length) return subjects.length ? "check" : "likely";
  return "meets";
};
