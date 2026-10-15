import { describe, expect, it } from "vitest";
import * as core from "../src/index.ts";
import { affordability, estimateCost, exclusionReasons, runMatch } from "../src/index.ts";
import { OCT_15, answers, prog, settings, uni } from "./fixtures.ts";

const input = (over = {}) => ({ answers: answers(over), fields: ["computing"] });

describe("cost (rule 4)", () => {
  it("annual = tuition + accommodation + living + insurance, in TZS", () => {
    const c = estimateCost(prog("p", "u"), settings.rates);
    expect(c.annualTzs).toBe((2000 + 800 + 1200 + 200) * 2500);
    expect(c.fullCostLocal).toBe(4200 * 4 + 500 + 1000);
    expect(c.fullCostTzs).toBe((4200 * 4 + 1500) * 2500);
  });
  it("gives no full cost unless every component is entered", () => {
    expect(estimateCost(prog("p", "u", { visaTravel: null }), settings.rates).fullCostTzs).toBeNull();
    expect(estimateCost(prog("p", "u", { livingPerYear: null }), settings.rates).annualIncludesLiving).toBe(false);
  });
  it("gives no TZS figure without an exchange rate", () => {
    expect(estimateCost(prog("p", "u", { currency: "PLN" }), settings.rates).annualTzs).toBeNull();
  });
});

describe("hard filters", () => {
  const u = uni("u1");
  it("rule 3: excludes unapproved, unverified, unsourced or inactive programmes", () => {
    const r = (p = {}, uo = {}) => exclusionReasons(prog("p", "u1", p), uni("u1", uo), input(), settings, OCT_15);
    expect(r()).toEqual([]);
    expect(r({ feeVerified: false })).toContain("not_listed");
    expect(r({}, { approvedPartner: false })).toContain("not_listed");
    expect(r({ feeSourceUrl: null })).toContain("not_listed");
    expect(r({ feeLastChecked: null })).toContain("not_listed");
    expect(r({ active: false })).toContain("not_listed");
  });
  it("field, level, destination, language", () => {
    expect(exclusionReasons(prog("p", "u1", { field: "medicine" }), u, input(), settings, OCT_15)).toEqual(["field"]);
    expect(exclusionReasons(prog("p", "u1", { level: "master" }), u, input(), settings, OCT_15)).toEqual(["level"]);
    expect(exclusionReasons(prog("p", "u1"), uni("u1", { country: "PL" }), input(), settings, OCT_15)).toEqual(["destination"]);
    expect(exclusionReasons(prog("p", "u1"), uni("u1", { country: "PL" }), input({ openToAdvice: true }), settings, OCT_15)).toEqual([]);
    expect(exclusionReasons(prog("p", "u1", { language: "Polish" }), u, input(), settings, OCT_15)).toEqual(["language"]);
    expect(exclusionReasons(prog("p", "u1", { language: "Polish" }), u, input({ languagePref: "english_and_other" }), settings, OCT_15)).toEqual([]);
  });
  it("budget: allows up to the band maximum plus the tolerance (default 10%)", () => {
    // b2 max 20M; 22M allowed, just above excluded. Annual = tuition only here.
    const only = (usd: number) => prog("p", "u1", { tuitionPerYear: usd, accommodationPerYear: 0, livingPerYear: 0, insurancePerYear: 0 });
    expect(exclusionReasons(only(8800), u, input(), settings, OCT_15)).toEqual([]); // 22.0M
    expect(exclusionReasons(only(8801), u, input(), settings, OCT_15)).toEqual(["budget"]);
    expect(exclusionReasons(only(99999), u, input({ budgetBandId: "b6" }), settings, OCT_15)).toEqual([]);
  });
  it("intake: next intake within 9 months, with 3 months to prepare", () => {
    // 15 Oct: Nov and Dec are too close; Jan–Jul fit "next"; Aug–Oct do not.
    const r = (m: number, pref: "next" | "within_12m") =>
      exclusionReasons(prog("p", "u1", { intakeMonths: [m] }), u, input({ startPref: pref }), settings, OCT_15);
    expect(r(11, "next")).toEqual(["intake"]);
    expect(r(1, "next")).toEqual([]);
    expect(r(7, "next")).toEqual([]);
    expect(r(8, "next")).toEqual(["intake"]);
    expect(r(10, "within_12m")).toEqual([]);
    expect(r(11, "within_12m")).toEqual(["intake"]);
  });
});

describe("scoring", () => {
  it("affordability: 1 at no cost, 0.5 at the band maximum, 0 at the tolerance limit", () => {
    const band = { id: "b", minTzs: 0, maxTzs: 100 };
    const v = [0, 100, 105, 110, 120].map((a) => affordability(a, band, 0.1));
    [1, 0.5, 0.25, 0, 0].forEach((x, i) => expect(v[i]).toBeCloseTo(x, 9));
    expect(affordability(null, band, 0.1)).toBe(0.25);
  });
  it("produces a 0–100 score whose factor points add up", () => {
    const res = runMatch(input(), [prog("p1", "u1")], [uni("u1")], settings, OCT_15);
    const s = res.shown[0];
    expect(s.score).toBeGreaterThan(0);
    expect(s.score).toBeLessThanOrEqual(100);
    expect(Math.abs(s.factors.reduce((t, f) => t + f.points, 0) - s.score)).toBeLessThan(1);
  });
  it("staff weights change the order", () => {
    const ps = [prog("cheap", "u1", { tuitionPerYear: 500, qualityScore: 10 }), prog("good", "u1", { tuitionPerYear: 3000, qualityScore: 100 })];
    const noQuality = { ...settings, weights: { ...settings.weights, quality: 0 } };
    const byCost = runMatch(input(), ps, [uni("u1")], noQuality, OCT_15);
    expect(byCost.shown[0].programmeId).toBe("cheap");
    const w = { ...settings, weights: { ...settings.weights, affordability: 0, quality: 100 } };
    expect(runMatch(input(), ps, [uni("u1")], w, OCT_15).shown[0].programmeId).toBe("good");
  });
  it("tie-breaker: lower full cost first", () => {
    // Same annual cost (same affordability); different one-time fees.
    const ps = [prog("a", "u1", { oneTimeFees: 900 }), prog("b", "u1", { oneTimeFees: 100 })];
    const res = runMatch(input(), ps, [uni("u1")], settings, OCT_15);
    expect(res.shown[0].score).toBe(res.shown[1].score);
    expect(res.shown.map((s) => s.programmeId)).toEqual(["b", "a"]);
  });
  it("explains each result with 2–3 reasons", () => {
    const res = runMatch(input(), [prog("p1", "u1"), prog("p2", "u1", { tuitionPerYear: 1000 })], [uni("u1")], settings, OCT_15);
    for (const s of res.shown) {
      expect(s.reasons.length).toBeGreaterThanOrEqual(2);
      expect(s.reasons.length).toBeLessThanOrEqual(3);
    }
  });
});

describe("results", () => {
  it("shows at most 3 and explains why there are fewer", () => {
    const ps = [prog("ok", "u1"), prog("dear", "u1", { tuitionPerYear: 9000 }), prog("pl", "u2")];
    const res = runMatch(input(), ps, [uni("u1"), uni("u2", { country: "PL" })], settings, OCT_15);
    expect(res.shown.map((s) => s.programmeId)).toEqual(["ok"]);
    expect(res.fewerBecause).toEqual(expect.arrayContaining(["budget", "destination"]));
    const five = Array.from({ length: 5 }, (_, i) => prog(`p${i}`, "u1", { tuitionPerYear: 1000 + i * 100 }));
    expect(runMatch(input(), five, [uni("u1")], settings, OCT_15).shown).toHaveLength(3);
  });
  it("never shows an unverified programme, even as the only one in the field", () => {
    const res = runMatch(input(), [prog("p", "u1", { feeVerified: false })], [uni("u1")], settings, OCT_15);
    expect(res.shown).toEqual([]);
    expect(res.noMatch).toBe(true);
  });
  it("diversity: swaps the third result for another cost level within 10 points", () => {
    // Four programmes: three in band b2 (10–20M), one in b1 (<10M) scoring slightly lower.
    const same = (id: string, t: number) => prog(id, "u1", { tuitionPerYear: t, accommodationPerYear: 0, livingPerYear: 0, insurancePerYear: 0, qualityScore: 100 });
    const ps = [same("a", 4100), same("b", 4200), same("c", 4300), prog("low", "u1", { tuitionPerYear: 3500, accommodationPerYear: 0, livingPerYear: 0, insurancePerYear: 0, qualityScore: 0 })];
    const res = runMatch(input({ budgetBandId: "b6" }), ps, [uni("u1")], settings, OCT_15);
    // Top band: affordability is 1 for all, so quality decides; "low" is 10 points behind.
    expect(res.diversitySwapped).toBe(true);
    expect(res.shown.map((s) => s.programmeId)).toEqual(["a", "b", "low"]);
    const strict = runMatch(input({ budgetBandId: "b6" }), ps, [uni("u1")], { ...settings, diversityMaxDrop: 5 }, OCT_15);
    expect(strict.diversitySwapped).toBe(false);
  });
});

describe("rule 5: option in Tanzania", () => {
  const tz = uni("tz", { country: "TZ" });
  it("adds a Tanzanian programme that fits as well, even if Tanzania was not selected", () => {
    const ps = [prog("abroad", "u1"), prog("local", "tz", { currency: "TZS", tuitionPerYear: 3_000_000, accommodationPerYear: 1_000_000, livingPerYear: 2_000_000, insurancePerYear: 0, oneTimeFees: 0, visaTravel: 0 })];
    const res = runMatch(input(), ps, [uni("u1"), tz], settings, OCT_15);
    expect(res.shown.map((s) => s.programmeId)).toEqual(["abroad"]);
    expect(res.tanzaniaOption?.programmeId).toBe("local");
  });
  it("does not add a Tanzanian programme that fits worse", () => {
    const ps = [
      prog("abroad", "u1", { tuitionPerYear: 500 }),
      prog("local", "tz", { currency: "TZS", tuitionPerYear: 15_000_000, qualityScore: 0, entry: { summary: "", acceptedPriorLevels: ["diploma"] } }),
    ];
    const res = runMatch(input(), ps, [uni("u1"), uni("tz", { country: "TZ", welfareRating: 0, recognitionStatus: "pending", recognitionCheckedOn: null })], settings, OCT_15);
    expect(res.tanzaniaOption).toBeNull();
  });
  it("does not duplicate a Tanzanian programme already in the top 3", () => {
    const ps = [prog("local", "tz", { currency: "TZS", tuitionPerYear: 2_000_000 })];
    const res = runMatch(input({ destinations: ["TZ"] }), ps, [tz], settings, OCT_15);
    expect(res.shown[0].programmeId).toBe("local");
    expect(res.tanzaniaOption).toBeNull();
  });
  it("still applies every other filter to the Tanzanian option", () => {
    const ps = [prog("local", "tz", { feeVerified: false, currency: "TZS" })];
    expect(runMatch(input(), ps, [tz], settings, OCT_15).tanzaniaOption).toBeNull();
  });
});

describe("rule 1: no commission anywhere in the engine", () => {
  it("the engine's types and settings have no commission field", () => {
    const keys = JSON.stringify([Object.keys(prog("p", "u")), Object.keys(uni("u")), Object.keys(settings), Object.keys(settings.weights)]);
    expect(keys).not.toMatch(/commission/i);
    expect(Object.keys(core).join(",")).not.toMatch(/commission/i);
  });
  it("adding an unknown commission property to a programme does not change results", () => {
    const ps = [prog("a", "u1"), prog("b", "u1", { tuitionPerYear: 2100 })];
    const tainted = ps.map((p, i) => ({ ...p, commission: i === 1 ? 99999 : 0 }));
    const a = runMatch(input(), ps, [uni("u1")], settings, OCT_15);
    const b = runMatch(input(), tainted, [uni("u1")], settings, OCT_15);
    expect(b.shown.map((s) => [s.programmeId, s.score])).toEqual(a.shown.map((s) => [s.programmeId, s.score]));
  });
});

describe("budget gap", () => {
  it("is true when every relevant programme costs more than the band maximum", () => {
    const ps = [prog("a", "u1", { tuitionPerYear: 9000 }), prog("b", "u1", { tuitionPerYear: 7000, level: "master" })];
    expect(core.budgetGap(input(), ps, [uni("u1")], settings)).toBe(true);
    expect(core.budgetGap(input({ budgetBandId: "b4" }), ps, [uni("u1")], settings)).toBe(false);
    expect(core.budgetGap(input(), [], [uni("u1")], settings)).toBe(false);
  });
});
