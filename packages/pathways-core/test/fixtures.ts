// Fictional test data only. Not real universities, programmes or fees.
import { DEFAULT_SETTINGS, type MatchSettings, type Programme, type ScreeningAnswers, type University } from "../src/index.ts";

export const settings: MatchSettings = {
  ...DEFAULT_SETTINGS,
  rates: [
    { currency: "USD", tzsPerUnit: 2500, asOf: "2026-10-01" },
    { currency: "EUR", tzsPerUnit: 2800, asOf: "2026-10-01" },
  ],
};

export const uni = (id: string, over: Partial<University> = {}): University => ({
  id,
  name: `Test University ${id}`,
  country: "IN",
  city: "Test City",
  approvedPartner: true,
  recognitionStatus: "recognised",
  recognitionCheckedOn: "2026-09-01",
  welfareRating: 4,
  ...over,
});

export const prog = (id: string, universityId: string, over: Partial<Programme> = {}): Programme => ({
  id,
  universityId,
  name: `Programme ${id}`,
  field: "computing",
  level: "bachelor",
  durationYears: 4,
  language: "English",
  intakeMonths: [2, 9],
  entry: { summary: "ACSEE Division III or better", acceptedPriorLevels: ["acsee"], maxAcseeDivision: 3 },
  tuitionPerYear: 2000,
  currency: "USD",
  feeYear: "2026/27",
  oneTimeFees: 500,
  accommodationPerYear: 800,
  livingPerYear: 1200,
  insurancePerYear: 200,
  visaTravel: 1000,
  feeSourceUrl: "https://example.test/fees",
  feeLastChecked: "2026-09-15",
  feeVerified: true,
  qualityScore: 70,
  active: true,
  ...over,
});

export const answers = (over: Partial<ScreeningAnswers> = {}): ScreeningAnswers => ({
  educationLevel: "acsee",
  yearCompleted: 2026,
  acseeDivision: 2,
  subjects: ["PCM"],
  resultsPending: false,
  studyLevel: "bachelor",
  startPref: "unsure",
  destinations: ["IN"],
  openToAdvice: false,
  budgetBandId: "b2", // 10–20M TZS
  payer: "family",
  languagePref: "english_only",
  passport: "none",
  ...over,
});

export const OCT_15 = new Date(Date.UTC(2026, 9, 15));
