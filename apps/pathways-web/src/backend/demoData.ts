// DEMO — not real. Fictional institutions, programmes, fees and rates for
// reviews, training and automated tests. Never import into production.
import { DEFAULT_SETTINGS, type MatchSettings, type Programme, type UniversityRecord } from "@tusome/pathways-core";
import type { StaffScholarship } from "./types.ts";

export const DEMO_SETTINGS: MatchSettings = {
  ...DEFAULT_SETTINGS,
  rates: [
    { currency: "USD", tzsPerUnit: 2500, asOf: "2026-10-01" },
    { currency: "EUR", tzsPerUnit: 2750, asOf: "2026-10-01" },
    { currency: "MYR", tzsPerUnit: 560, asOf: "2026-10-01" },
  ],
};

type U = Pick<UniversityRecord, "id" | "name" | "country" | "city" | "welfareRating" | "recognitionStatus" | "recognitionCheckedOn"> & { approved?: boolean };

const unis: U[] = [
  { id: "du-in-1", name: "DEMO Western Hills University", country: "IN", city: "Pune", welfareRating: 4, recognitionStatus: "recognised", recognitionCheckedOn: "2026-08-20" },
  { id: "du-in-2", name: "DEMO Southern Institute of Technology", country: "IN", city: "Chennai", welfareRating: 3, recognitionStatus: "recognised", recognitionCheckedOn: "2026-07-11" },
  { id: "du-pl-1", name: "DEMO Vistula Medical Academy", country: "PL", city: "Kraków", welfareRating: 4, recognitionStatus: "recognised", recognitionCheckedOn: "2026-09-02" },
  { id: "du-pl-2", name: "DEMO Baltic Business School", country: "PL", city: "Gdańsk", welfareRating: 3.5, recognitionStatus: "pending", recognitionCheckedOn: null },
  { id: "du-it-1", name: "DEMO Po Valley Polytechnic", country: "IT", city: "Turin", welfareRating: 4, recognitionStatus: "recognised", recognitionCheckedOn: "2026-06-30" },
  { id: "du-tr-1", name: "DEMO Bosphorus Health University", country: "TR", city: "Istanbul", welfareRating: 3.5, recognitionStatus: "recognised", recognitionCheckedOn: "2026-08-01" },
  { id: "du-my-1", name: "DEMO Straits University College", country: "MY", city: "Kuala Lumpur", welfareRating: 4.5, recognitionStatus: "recognised", recognitionCheckedOn: "2026-09-10" },
  { id: "du-tz-1", name: "DEMO Coast University College", country: "TZ", city: "Dar es Salaam", welfareRating: 4, recognitionStatus: "recognised", recognitionCheckedOn: "2026-09-12" },
  { id: "du-tz-2", name: "DEMO Highlands Health Sciences Institute", country: "TZ", city: "Mbeya", welfareRating: 3.5, recognitionStatus: "recognised", recognitionCheckedOn: "2026-09-12" },
  { id: "du-in-3", name: "DEMO Unapproved College", country: "IN", city: "Delhi", welfareRating: 2, recognitionStatus: "pending", recognitionCheckedOn: null, approved: false },
];

export const DEMO_UNIVERSITIES: UniversityRecord[] = unis.map((u) => ({
  ...u,
  type: u.country === "TZ" ? "Private university college" : "Private university",
  accreditationEvidence: "DEMO — fictional record",
  recognitionSource: u.recognitionCheckedOn ? "DEMO — fictional check" : "",
  approvedPartner: u.approved ?? true,
  internationalOfficeContact: "intl@demo.example",
  welfareNotes: "DEMO — fictional due-diligence notes.",
  fundingDocsAtOffer: u.country === "PL",
  isDemo: true,
}));

type P = [id: string, uni: string, name: string, field: string, level: Programme["level"], years: number, lang: string, intakes: number[],
  tuition: number, cur: string, living: number | null, extra?: Partial<Programme>];

const ACSEE_SCI = { summary: "ACSEE with Division III or better, including Biology and Chemistry", acceptedPriorLevels: ["acsee" as const], maxAcseeDivision: 3, requiredSubjects: ["Biology", "Chemistry"] };
const ACSEE_ANY = { summary: "ACSEE Division III or better, or a relevant diploma", acceptedPriorLevels: ["acsee" as const, "diploma" as const], maxAcseeDivision: 3 };
const ACSEE_MATH = { summary: "ACSEE Division III or better with Mathematics (or diploma)", acceptedPriorLevels: ["acsee" as const, "diploma" as const], maxAcseeDivision: 3, requiredSubjects: ["Math"] };
const CSEE = { summary: "CSEE with at least four passes", acceptedPriorLevels: ["csee" as const, "acsee" as const] };
const BACHELOR = { summary: "A relevant bachelor's degree with a GPA of 3.0 or above", acceptedPriorLevels: ["bachelor" as const] };

const progs: P[] = [
  ["dp-1", "du-in-1", "BSc Nursing", "nursing", "bachelor", 4, "English", [8], 2600, "USD", 1500, { entry: ACSEE_SCI }],
  ["dp-2", "du-in-1", "BTech Computer Science", "computing", "bachelor", 4, "English", [7, 8], 3000, "USD", 1500, { entry: ACSEE_MATH }],
  ["dp-3", "du-in-2", "BCom Accounting", "accounting", "bachelor", 3, "English", [7], 1800, "USD", 1300, { entry: ACSEE_ANY }],
  ["dp-4", "du-in-2", "BTech Civil Engineering", "civil_engineering", "bachelor", 4, "English", [7], 2800, "USD", 1300, { entry: ACSEE_MATH }],
  ["dp-5", "du-in-2", "MBA", "business", "master", 2, "English", [1, 7], 4200, "USD", 1500, { entry: BACHELOR }],
  ["dp-6", "du-pl-1", "Medicine (MD, English division)", "medicine", "bachelor", 6, "English", [10], 12500, "EUR", 4800, { entry: ACSEE_SCI }],
  ["dp-7", "du-pl-1", "Pharmacy (English division)", "pharmacy", "bachelor", 5, "English", [10], 9000, "EUR", 4800, { entry: ACSEE_SCI }],
  ["dp-8", "du-pl-2", "BA Business Management", "business", "bachelor", 3, "English", [2, 10], 3600, "EUR", 4200, { entry: ACSEE_ANY }],
  ["dp-9", "du-pl-2", "Foundation Year (Business)", "business", "foundation", 1, "English", [2, 10], 2500, "EUR", 4200, { entry: CSEE }],
  ["dp-10", "du-it-1", "BSc Architecture", "architecture", "bachelor", 3, "English", [9], 3900, "EUR", 7500, { entry: ACSEE_MATH }],
  ["dp-11", "du-it-1", "BSc Civil Engineering", "civil_engineering", "bachelor", 3, "Italian", [9], 2900, "EUR", 7500, { entry: ACSEE_MATH }],
  ["dp-12", "du-tr-1", "Medicine (English)", "medicine", "bachelor", 6, "English", [9], 18000, "USD", 4000, { entry: ACSEE_SCI }],
  ["dp-13", "du-tr-1", "BSc Nursing (Turkish, with prep year)", "nursing", "bachelor", 4, "Turkish", [9], 4000, "USD", 4000, { entry: ACSEE_SCI }],
  ["dp-14", "du-my-1", "BSc Data Science", "data_science", "bachelor", 3, "English", [1, 5, 9], 26000, "MYR", 18000, { entry: ACSEE_MATH }],
  ["dp-15", "du-my-1", "Diploma in Information Technology", "computing", "diploma", 2.5, "English", [1, 5, 9], 16000, "MYR", 18000, { entry: CSEE }],
  ["dp-16", "du-my-1", "LLB Law", "law", "bachelor", 4, "English", [9], 30000, "MYR", 18000, { entry: ACSEE_ANY }],
  ["dp-17", "du-tz-1", "BSc Nursing", "nursing", "bachelor", 4, "English", [10], 2_800_000, "TZS", 3_000_000, { entry: ACSEE_SCI, oneTimeFees: 300_000, visaTravel: 0, insurancePerYear: 50_400 }],
  ["dp-18", "du-tz-1", "BSc Computer Science", "computing", "bachelor", 3, "English", [10], 2_400_000, "TZS", 3_000_000, { entry: ACSEE_MATH, oneTimeFees: 300_000, visaTravel: 0, insurancePerYear: 50_400 }],
  ["dp-19", "du-tz-2", "Doctor of Medicine (MD)", "medicine", "bachelor", 5, "English", [10], 5_500_000, "TZS", 2_400_000, { entry: ACSEE_SCI, oneTimeFees: 400_000, visaTravel: 0, insurancePerYear: 50_400 }],
  ["dp-20", "du-tz-2", "Diploma in Pharmaceutical Sciences", "pharmacy", "diploma", 3, "English", [10], 1_800_000, "TZS", 2_400_000, { entry: CSEE, oneTimeFees: 200_000, visaTravel: 0, insurancePerYear: 50_400 }],
  ["dp-21", "du-in-3", "BSc Nursing (not approved)", "nursing", "bachelor", 4, "English", [8], 900, "USD", 900, { entry: ACSEE_SCI }],
  ["dp-22", "du-in-1", "BSc Nursing (fee not verified)", "nursing", "bachelor", 4, "English", [8], 1000, "USD", 1500, { entry: ACSEE_SCI, feeVerified: false }],
];

export const DEMO_PROGRAMMES: Programme[] = progs.map(([id, uni, name, field, level, years, language, intakes, tuition, currency, living, extra]) => {
  const tz = currency === "TZS";
  return {
    id,
    universityId: uni,
    name: `${name} (DEMO)`,
    field,
    level,
    durationYears: years,
    language,
    intakeMonths: intakes,
    entry: { summary: "", acceptedPriorLevels: [] },
    tuitionPerYear: tuition,
    currency,
    feeYear: "2027/28",
    oneTimeFees: tz ? 0 : Math.round(tuition * 0.15),
    accommodationPerYear: tz ? 0 : living === null ? null : Math.round(living * 0.5),
    livingPerYear: living === null ? null : tz ? living : Math.round(living * 0.5),
    insurancePerYear: tz ? 0 : currency === "MYR" ? 900 : 300,
    visaTravel: tz ? 0 : currency === "MYR" ? 6000 : currency === "EUR" ? 1100 : 1200,
    feeSourceUrl: "https://demo.example/fees",
    feeLastChecked: "2026-09-15",
    feeVerified: true,
    qualityScore: 60 + ((id.length * 7 + years * 3) % 30),
    active: true,
    isDemo: true,
    ...extra,
  };
});

const inDays = (d: number) => new Date(Date.now() + d * 86_400_000).toISOString().slice(0, 10);

/** DEMO — fictional scholarships. Real ones are entered and verified by staff. */
export const DEMO_SCHOLARSHIPS: StaffScholarship[] = [
  { id: "ds-1", name: "DEMO Western Hills Merit Award", provider: "DEMO Western Hills University", country: "IN", levels: ["bachelor"], fields: [], coverage: "partial", amountText: "Up to 30% of tuition (DEMO)", eligibilitySummary: "ACSEE Division I or II; applied for a bachelor's programme.", deadline: inDays(45), applicationUrl: "https://demo.example/apply", sourceUrl: "https://demo.example/scholarship", lastChecked: "2026-09-20", verified: true, active: true, isDemo: true },
  { id: "ds-2", name: "DEMO Health Futures Scholarship", provider: "DEMO Foundation", country: "ANY", levels: ["bachelor", "diploma"], fields: ["nursing", "medicine", "pharmacy"], coverage: "full", amountText: "Tuition and a living allowance (DEMO)", eligibilitySummary: "Tanzanian citizens with an offer in a health programme; shows financial need.", deadline: inDays(20), applicationUrl: "https://demo.example/apply", sourceUrl: "https://demo.example/health", lastChecked: "2026-10-01", verified: true, active: true, isDemo: true },
  { id: "ds-3", name: "DEMO Straits Tech Bursary", provider: "DEMO Straits University College", country: "MY", levels: ["bachelor", "diploma"], fields: ["computing", "data_science"], coverage: "tuition", amountText: "50% tuition, first year (DEMO)", eligibilitySummary: "Strong mathematics results.", deadline: null, applicationUrl: null, sourceUrl: "https://demo.example/tech", lastChecked: "2026-09-10", verified: true, active: true, isDemo: true },
  { id: "ds-4", name: "DEMO Vistula Excellence Grant", provider: "DEMO Vistula Medical Academy", country: "PL", levels: ["bachelor"], fields: ["medicine"], coverage: "partial", amountText: "EUR 2,000 per year (DEMO)", eligibilitySummary: "Top entrance-exam results.", deadline: inDays(70), applicationUrl: null, sourceUrl: "https://demo.example/vistula", lastChecked: "2026-08-30", verified: true, active: true, isDemo: true },
  { id: "ds-5", name: "DEMO Unverified Grant (hidden)", provider: "Unknown", country: "IN", levels: [], fields: [], coverage: "full", amountText: "", eligibilitySummary: "", deadline: null, applicationUrl: null, sourceUrl: null, lastChecked: null, verified: false, active: true, isDemo: true },
];
