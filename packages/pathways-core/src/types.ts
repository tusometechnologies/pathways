// Shared types for Study Abroad Pathways. No Deno or Node APIs: this package
// runs in the web app, in Supabase Edge Functions (Deno) and in unit tests.
//
// Rule 1 (fit-based matching): nothing in this file, and nothing the matching
// engine reads, may describe a commission. A test checks this.

export type Lang = "en" | "sw";

/** ISO 3166-1 alpha-2 codes for the countries the service covers. */
export const DESTINATIONS = ["IN", "PL", "IT", "TR", "MY", "TZ"] as const;
export type Destination = (typeof DESTINATIONS)[number];

export const EDUCATION_LEVELS = ["csee", "acsee", "diploma", "bachelor", "other"] as const;
/** The student's current or most recent level of education. */
export type EducationLevel = (typeof EDUCATION_LEVELS)[number];

export const STUDY_LEVELS = ["foundation", "diploma", "bachelor", "master"] as const;
/** The level of study the student wants (and a programme's level). */
export type StudyLevel = (typeof STUDY_LEVELS)[number];

export const START_PREFS = ["next", "within_12m", "unsure"] as const;
export type StartPref = (typeof START_PREFS)[number];

export const PAYERS = ["family", "sponsor", "loan", "scholarship_needed", "undecided"] as const;
export type Payer = (typeof PAYERS)[number];

export const LANGUAGE_PREFS = ["english_only", "english_and_other"] as const;
export type LanguagePref = (typeof LANGUAGE_PREFS)[number];

export const PASSPORT_STATUSES = ["valid", "applied", "none"] as const;
export type PassportStatus = (typeof PASSPORT_STATUSES)[number];

/** A budget band: the most the family can pay per year (tuition + living), in TZS. */
export interface BudgetBand {
  id: string;
  minTzs: number;
  /** null = no upper limit (top band). */
  maxTzs: number | null;
}

/** Answers from the screening questions (Screen 2). */
export interface ScreeningAnswers {
  educationLevel: EducationLevel;
  yearCompleted: number;
  /** ACSEE division (1 = Division I … 4 = Division IV), when known. */
  acseeDivision?: 1 | 2 | 3 | 4 | null;
  /** Subject combination or main subjects, e.g. ["PCB"] or ["Physics", "Chemistry"]. */
  subjects: string[];
  resultsPending: boolean;
  studyLevel: StudyLevel;
  startPref: StartPref;
  /** Empty with openToAdvice = true means "Open to advice" only. */
  destinations: Destination[];
  openToAdvice: boolean;
  budgetBandId: string;
  payer: Payer;
  languagePref: LanguagePref;
  passport: PassportStatus;
}

export type RecognitionStatus = "recognised" | "pending" | "not_recognised";

export interface University {
  id: string;
  name: string;
  country: Destination;
  city: string;
  approvedPartner: boolean;
  recognitionStatus: RecognitionStatus;
  /** ISO date the recognition in Tanzania was last checked, or null. */
  recognitionCheckedOn: string | null;
  /** Support and welfare rating from staff due diligence, 0–5, or null. */
  welfareRating: number | null;
  isDemo?: boolean;
}

/** Entry requirements in a form the engine can check. Free text goes in `summary`. */
export interface EntryRequirements {
  summary: string;
  /** Prior education levels the programme accepts. Empty = not specified. */
  acceptedPriorLevels: EducationLevel[];
  /** Worst ACSEE division accepted (e.g. 3 = Division I–III). */
  maxAcseeDivision?: number | null;
  /** Subjects that must appear in the student's subjects (case-insensitive). */
  requiredSubjects?: string[];
}

export interface Programme {
  id: string;
  universityId: string;
  name: string;
  /** Field-of-study code, e.g. "medicine", "nursing", "computing". */
  field: string;
  level: StudyLevel;
  durationYears: number;
  /** Language of instruction, e.g. "English", "Polish". */
  language: string;
  /** Intake months, 1–12. */
  intakeMonths: number[];
  entry: EntryRequirements;
  /** Tuition per year in `currency` as published. */
  tuitionPerYear: number;
  currency: string;
  feeYear: string;
  /** Optional cost components in `currency`; null = not entered by staff. */
  oneTimeFees: number | null;
  accommodationPerYear: number | null;
  livingPerYear: number | null;
  insurancePerYear: number | null;
  /** Visa and travel, one-time. */
  visaTravel: number | null;
  feeSourceUrl: string | null;
  feeLastChecked: string | null;
  feeVerified: boolean;
  /** Programme quality evidence entered by staff, 0–100, or null. */
  qualityScore: number | null;
  active: boolean;
  isDemo?: boolean;
}

export interface ExchangeRate {
  currency: string;
  /** TZS per one unit of `currency`. */
  tzsPerUnit: number;
  asOf: string;
}

export interface MatchWeights {
  academic: number;
  affordability: number;
  recognition: number;
  destination: number;
  quality: number;
  welfare: number;
}

export interface MatchSettings {
  weights: MatchWeights;
  /** How far above the budget band's maximum a programme may be, e.g. 0.1. */
  budgetTolerance: number;
  /** Intakes sooner than this many months are too close to apply for. */
  minLeadMonths: number;
  /** Diversity swap allowed only if the swapped-in score is within this many points. */
  diversityMaxDrop: number;
  budgetBands: BudgetBand[];
  rates: ExchangeRate[];
}

export interface Profession {
  id: string;
  nameEn: string;
  nameSw: string;
  aliases: string[];
  fields: string[];
  regulated: boolean;
}
