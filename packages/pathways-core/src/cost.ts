import { toTzs } from "./money.ts";
import type { ExchangeRate, Programme } from "./types.ts";

export interface CostEstimate {
  /** Tuition + accommodation + living + insurance per year, in TZS. Null without an exchange rate. */
  annualTzs: number | null;
  /** True when staff entered living costs, so annualTzs covers what the budget question asks about. */
  annualIncludesLiving: boolean;
  /** Whole-programme cost in TZS; null unless every component has been entered (rule 4). */
  fullCostTzs: number | null;
  /** The same in the published currency. */
  fullCostLocal: number | null;
  tuitionPerYearTzs: number | null;
}

const num = (x: number | null) => x ?? 0;

/**
 * Rule 4: full cost, not just tuition. The full cost is shown only when staff
 * have entered every component; otherwise the counsellor provides it.
 * One-time fees and visa/travel are excluded from the annual figure that is
 * compared with the yearly budget.
 */
export const estimateCost = (p: Programme, rates: ExchangeRate[]): CostEstimate => {
  const livingKnown = p.livingPerYear !== null;
  const annualLocal = p.tuitionPerYear + num(p.accommodationPerYear) + num(p.livingPerYear) + num(p.insurancePerYear);
  const complete = [p.oneTimeFees, p.accommodationPerYear, p.livingPerYear, p.insurancePerYear, p.visaTravel].every(
    (x) => x !== null,
  );
  const fullCostLocal = complete ? annualLocal * p.durationYears + num(p.oneTimeFees) + num(p.visaTravel) : null;
  return {
    annualTzs: toTzs(annualLocal, p.currency, rates),
    annualIncludesLiving: livingKnown,
    fullCostTzs: fullCostLocal === null ? null : toTzs(fullCostLocal, p.currency, rates),
    fullCostLocal,
    tuitionPerYearTzs: toTzs(p.tuitionPerYear, p.currency, rates),
  };
};
