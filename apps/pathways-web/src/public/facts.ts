// Destination facts, computed only from listed (approved, fee-verified)
// programmes. No typed-in statistics: if the catalogue has nothing, the page
// says so.
import { toTzs, type ExchangeRate } from "@tusome/pathways-core";
import type { ListedProgramme } from "../backend/types.ts";

export interface DestinationFacts {
  country: string;
  count: number;
  /** Tuition per year range in TZS, or null when no programme has a rate. */
  tuitionTzs: { min: number; max: number } | null;
  /** Range in the published currency when all programmes use one currency. */
  tuitionLocal: { currency: string; min: number; max: number } | null;
  fields: string[];
  levels: string[];
  /** Oldest "fee last checked" date among them, so the page never overstates freshness. */
  oldestFeeCheck: string | null;
}

const LEVEL_ORDER = ["foundation", "diploma", "bachelor", "master"];

export const destinationFacts = (country: string, all: ListedProgramme[], rates: ExchangeRate[]): DestinationFacts => {
  const ps = all.filter((p) => p.country === country);
  const tzs = ps.map((p) => toTzs(p.tuitionPerYear, p.currency, rates)).filter((x): x is number => x !== null);
  const currencies = [...new Set(ps.map((p) => p.currency))];
  const dates = ps.map((p) => p.feeLastChecked).filter((d): d is string => !!d).sort();
  return {
    country,
    count: ps.length,
    tuitionTzs: tzs.length ? { min: Math.min(...tzs), max: Math.max(...tzs) } : null,
    tuitionLocal:
      ps.length && currencies.length === 1
        ? { currency: currencies[0], min: Math.min(...ps.map((p) => p.tuitionPerYear)), max: Math.max(...ps.map((p) => p.tuitionPerYear)) }
        : null,
    fields: [...new Set(ps.map((p) => p.field))].sort(),
    levels: [...new Set(ps.map((p) => p.level))].sort((a, b) => LEVEL_ORDER.indexOf(a) - LEVEL_ORDER.indexOf(b)),
    oldestFeeCheck: dates[0] ?? null,
  };
};

/** "civil_engineering" → "Civil engineering" (until fields get proper labels, P-O decisions item 5). */
export const fieldLabel = (code: string) => code.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());
