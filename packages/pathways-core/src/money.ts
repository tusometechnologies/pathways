import type { ExchangeRate } from "./types.ts";

/** Converts an amount to TZS with the admin-set rate. Null when no rate is set. */
export const toTzs = (amount: number, currency: string, rates: ExchangeRate[]): number | null => {
  const cur = currency.toUpperCase();
  if (cur === "TZS") return amount;
  const r = rates.find((x) => x.currency.toUpperCase() === cur);
  return r ? amount * r.tzsPerUnit : null;
};

export const rateFor = (currency: string, rates: ExchangeRate[]): ExchangeRate | null =>
  rates.find((x) => x.currency.toUpperCase() === currency.toUpperCase()) ?? null;

/** USD equivalent of a TZS amount, for showing alongside budget bands. Null without a USD rate. */
export const tzsToUsd = (tzs: number, rates: ExchangeRate[]): number | null => {
  const r = rateFor("USD", rates);
  return r ? tzs / r.tzsPerUnit : null;
};

/** Rounds for display: TZS to the nearest 10,000; other currencies to whole units. */
export const roundForDisplay = (amount: number, currency: string): number =>
  currency.toUpperCase() === "TZS" ? Math.round(amount / 10_000) * 10_000 : Math.round(amount);

export const formatMoney = (amount: number, currency: string, locale = "en-GB"): string =>
  `${currency.toUpperCase()} ${roundForDisplay(amount, currency).toLocaleString(locale)}`;
