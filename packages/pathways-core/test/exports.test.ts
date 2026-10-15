import { describe, expect, it } from "vitest";
import {
  affordabilityGap,
  demandBy,
  funnel,
  matchQuality,
  parseCsv,
  parseProgrammesCsv,
  programmesToCsv,
  registerCsv,
  revenue,
  toCsv,
  unmetDemand,
  type AnalyticsRow,
} from "../src/index.ts";
import { prog } from "./fixtures.ts";

const row = (id: string, over: Partial<AnalyticsRow> = {}): AnalyticsRow => ({
  studentId: id,
  steps: { started: "2026-10-01T08:00:00Z" },
  profession: "Nurse",
  fields: ["nursing"],
  level: "bachelor",
  destinations: ["IN"],
  openToAdvice: false,
  budgetBandId: "b2",
  region: "Mwanza",
  leadSource: "Facebook",
  counsellorId: null,
  intake: null,
  noMatch: false,
  budgetGap: false,
  chosenRank: null,
  counsellorOverride: false,
  payments: [],
  register: { pathwayAssessmentDate: null, shortlistedUniversities: [], applicationDate: null, offers: [], acceptedUniversity: null, visaStatus: null, consentOnFile: true },
  ...over,
});

describe("CSV", () => {
  it("round-trips quotes, commas and new lines; neutralises formulas", () => {
    const csv = toCsv(["a", "b"], [["x, \"y\"", "line1\nline2"], ["=HYPERLINK()", -5]]);
    expect(parseCsv(csv)).toEqual([["a", "b"], ["x, \"y\"", "line1\nline2"], ["'=HYPERLINK()", "-5"]]);
  });
  it("programme export re-imports to the same data", () => {
    const p = prog("p1", "u1", { entry: { summary: "Div III, with Biology", acceptedPriorLevels: ["acsee"], maxAcseeDivision: 3, requiredSubjects: ["Biology"] } });
    const back = parseProgrammesCsv(programmesToCsv([p])).rows[0];
    expect(back.errors).toEqual([]);
    expect(back.value).toEqual(p);
  });
  it("rejects a commission column (rule 1) and reports row errors", () => {
    expect(parseProgrammesCsv("name,commission\nX,10\n").fatal).toMatch(/commission/);
    const r = parseProgrammesCsv("name,university_id,field,level,duration_years,intake_months,tuition_per_year,currency,fee_verified\nX,u,f,phd,3,13,100,usd,true\n");
    expect(r.rows[0].errors.join(" ")).toMatch(/level.*intake_months.*fee_verified/s);
  });
});

describe("analytics", () => {
  const rows = [
    row("A", { steps: { started: "2026-10-01", screening_completed: "2026-10-01", results_viewed: "2026-10-01", option_chosen: "2026-10-02", paid: "2026-10-03" }, chosenRank: 1, payments: [{ amount: 50000, status: "success", at: "2026-10-03" }] }),
    row("B", { steps: { started: "2026-10-02", screening_completed: "2026-10-02" }, noMatch: true, profession: "Pilot", payments: [{ amount: 50000, status: "pending", at: "2026-10-02" }] }),
    row("C", { budgetGap: true, chosenRank: "tz", destinations: ["IN", "PL"] }),
  ];
  it("funnel counts and drop-off", () => {
    const f = funnel(rows);
    expect(f.find((l) => l.step === "started")!.count).toBe(3);
    expect(f.find((l) => l.step === "screening_completed")!.fromPrevious).toBeCloseTo(2 / 3);
    expect(f.find((l) => l.step === "paid")!.count).toBe(1);
  });
  it("demand, unmet demand, affordability gap, match quality, revenue", () => {
    expect(demandBy(rows, "destination")[0]).toEqual({ value: "IN", count: 3 });
    expect(unmetDemand(rows)).toEqual([{ value: "Pilot", count: 1 }]);
    expect(affordabilityGap(rows, "destination")[0]).toMatchObject({ value: "PL", share: 1 });
    expect(matchQuality(rows)).toMatchObject({ chose: 2, option1: 1, tanzania: 1 });
    expect(revenue(rows)).toMatchObject({ received: 50000, pending: 50000 });
  });
  it("the register export has the agreed columns and no personal fields", () => {
    const csv = registerCsv(rows);
    expect(csv.split("\r\n")[0]).toBe(
      "Student ID,Date of enquiry,Source of lead,Region,Programme interest,Pathway assessment date,Shortlisted universities,Application date,Offers,Accepted university,Visa status,Consent on file",
    );
    expect(csv).not.toMatch(/name|passport/i);
  });
});

import { programmeFromRow, programmeToRow, universityFromRow, universityToRow } from "../src/index.ts";
describe("database mapping", () => {
  it("programme and university rows round-trip", () => {
    const p = prog("p1", "u1");
    expect(programmeFromRow({ ...programmeToRow(p), is_demo: false })).toEqual({ ...p, entry: { ...p.entry, requiredSubjects: [] }, isDemo: false });
    const u = universityFromRow({ id: "u", name: "U", country: "IN", recognition_status: "pending", approved_partner: true });
    expect(universityFromRow(universityToRow(u) as Record<string, unknown> & { id: string })).toEqual(u);
  });
});
