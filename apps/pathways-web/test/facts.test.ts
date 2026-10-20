import { describe, expect, it } from "vitest";
import type { ListedProgramme } from "../src/backend/types.ts";
import { destinationFacts } from "../src/public/facts.ts";

const p = (over: Partial<ListedProgramme>): ListedProgramme => ({
  id: "x", universityId: "u", universityName: "U", country: "IN", city: "C", name: "N", field: "nursing", level: "bachelor", durationYears: 4,
  language: "English", intakeMonths: [9], entrySummary: "", tuitionPerYear: 1000, currency: "USD", feeYear: "", oneTimeFees: null,
  accommodationPerYear: null, livingPerYear: null, insurancePerYear: null, visaTravel: null, feeSourceUrl: "https://x", feeLastChecked: "2026-09-01",
  recognitionStatus: "recognised", recognitionCheckedOn: "2026-09-01", fundingDocsAtOffer: false, isDemo: false, ...over,
});
const rates = [{ currency: "USD", tzsPerUnit: 2500, asOf: "2026-10-01" }];

describe("destination facts", () => {
  it("summarises only that country's verified programmes", () => {
    const f = destinationFacts("IN", [p({ tuitionPerYear: 1000 }), p({ tuitionPerYear: 3000, field: "computing", level: "diploma", feeLastChecked: "2026-07-01" }), p({ country: "PL" })], rates);
    expect(f).toMatchObject({ count: 2, tuitionTzs: { min: 2_500_000, max: 7_500_000 }, tuitionLocal: { currency: "USD", min: 1000, max: 3000 },
      fields: ["computing", "nursing"], levels: ["diploma", "bachelor"], oldestFeeCheck: "2026-07-01" });
  });
  it("says nothing when there is nothing verified", () => {
    expect(destinationFacts("TR", [], rates)).toMatchObject({ count: 0, tuitionTzs: null, tuitionLocal: null, oldestFeeCheck: null });
  });
  it("gives no TZS range without an exchange rate, and no local range for mixed currencies", () => {
    const f = destinationFacts("IN", [p({ currency: "INR" }), p({ currency: "USD" })], []);
    expect(f.tuitionTzs).toBeNull();
    expect(f.tuitionLocal).toBeNull();
  });
});
