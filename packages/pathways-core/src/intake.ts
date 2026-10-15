import type { StartPref } from "./types.ts";

/**
 * Months from `today` to the next start of an intake month (0 = this month,
 * which is already too late to apply for). Null when there are no intakes.
 */
export const monthsToNextIntake = (intakeMonths: number[], today: Date): number | null => {
  const valid = intakeMonths.filter((m) => Number.isInteger(m) && m >= 1 && m <= 12);
  if (!valid.length) return null;
  const now = today.getMonth() + 1;
  return Math.min(...valid.map((m) => (m - now + 12) % 12 || 12));
};

/**
 * Hard filter on the preferred start. "Next intake" accepts an intake within
 * 9 months, "within 12 months" within 12; both need at least `minLeadMonths`
 * to prepare the application. "Not sure" never excludes a programme.
 */
export const intakeFits = (intakeMonths: number[], pref: StartPref, today: Date, minLeadMonths: number): boolean => {
  if (pref === "unsure") return true;
  const limit = pref === "next" ? 9 : 12;
  const now = today.getMonth() + 1;
  return intakeMonths.some((m) => {
    let ahead = (m - now + 12) % 12 || 12;
    while (ahead < minLeadMonths) ahead += 12;
    return ahead <= limit;
  });
};
