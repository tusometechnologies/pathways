// What must be in place before a file can be submitted (Screen 5) and paid
// for (Screen 6). The database repeats the critical checks (under-18 guardian
// consent, share consent, fee terms) so they cannot be bypassed from a client.

import type { EducationLevel } from "./types.ts";

export const DOC_TYPES = [
  "passport_bio",
  "csee_certificate",
  "acsee_certificate",
  "transcripts",
  "diploma_degree",
  "birth_certificate",
  "english_test",
  "sponsor_letter",
  "bank_statement",
  "offer_letter",
] as const;
export type DocType = (typeof DOC_TYPES)[number];

export type DocStatus = "uploaded" | "missing" | "to_follow";

/** Documents the student uploads; offer letters are added by staff. */
export const requiredDocs = (
  level: EducationLevel,
  opts: { fundingDocsAtOffer?: boolean } = {},
): DocType[] => {
  const docs: DocType[] = ["passport_bio", "csee_certificate", "birth_certificate"];
  if (level === "acsee" || level === "diploma" || level === "bachelor") docs.push("acsee_certificate");
  if (level === "diploma" || level === "bachelor") docs.push("transcripts", "diploma_degree");
  if (opts.fundingDocsAtOffer) docs.push("sponsor_letter");
  return docs;
};

export interface Person {
  name: string;
  relationship: string;
  phone: string;
  email?: string;
}

export interface OfferInfo {
  fullName: string;
  dateOfBirth: string; // YYYY-MM-DD
  sex: string;
  nationality: string;
  phone: string;
  email: string;
  address: string;
  region: string;
  passportNumber: string;
  passportIssue: string;
  passportExpiry: string;
  /** "to follow" when the student has no passport yet. */
  passportToFollow: boolean;
  guardian: Person | null;
  englishMedium: boolean | null;
  englishTest: string;
  englishScore: string;
  statement: string;
  fundingPlan: string;
  emergency: Person | null;
}

export interface Consents {
  store: boolean;
  shareWithUniversities: boolean;
  guardian: boolean;
  feeTerms: boolean;
  noGuarantee: boolean;
}

export type MissingItem =
  | "programme_choice"
  | "no_guarantee"
  | "full_name"
  | "date_of_birth"
  | "sex"
  | "nationality"
  | "phone"
  | "address"
  | "region"
  | "passport"
  | "passport_expired"
  | "guardian_details"
  | "guardian_consent"
  | "statement_length"
  | "funding_plan"
  | "emergency_contact"
  | "share_consent"
  | "fee_terms"
  | `doc:${DocType}`;

export const STATEMENT_MIN_WORDS = 150;
export const STATEMENT_MAX_WORDS = 400;

export const wordCount = (s: string) => (s.trim() ? s.trim().split(/\s+/).length : 0);

/** Whole years between a YYYY-MM-DD birth date and today. Null if the date is invalid. */
export const ageOn = (dob: string, today: Date): number | null => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dob);
  if (!m) return null;
  const [y, mo, d] = [+m[1], +m[2], +m[3]];
  const birth = new Date(Date.UTC(y, mo - 1, d));
  if (birth.getUTCMonth() !== mo - 1 || birth.getUTCDate() !== d) return null;
  let age = today.getUTCFullYear() - y;
  const md = (today.getUTCMonth() + 1) * 100 + today.getUTCDate();
  if (md < mo * 100 + d) age--;
  return age >= 0 && age < 120 ? age : null;
};

/** Rule 8: under 18 needs a parent/guardian. Unknown age is treated as needing one. */
export const needsGuardian = (dob: string, today: Date): boolean => {
  const age = ageOn(dob, today);
  return age === null || age < 18;
};

const filled = (s: string | undefined | null) => !!s && s.trim().length > 0;
const personOk = (p: Person | null) => !!p && filled(p.name) && filled(p.relationship) && filled(p.phone);

export interface ReadinessInput {
  chosenProgrammeIds: string[];
  info: OfferInfo;
  consents: Consents;
  docs: Partial<Record<DocType, DocStatus>>;
  educationLevel: EducationLevel;
  fundingDocsAtOffer?: boolean;
}

/**
 * Items still missing. `stage` "submit" = the offer-letter information is
 * complete; "pay" adds the fee-terms acceptance.
 */
export const missingItems = (x: ReadinessInput, stage: "submit" | "pay", today: Date): MissingItem[] => {
  const i = x.info;
  const out: MissingItem[] = [];
  if (!x.chosenProgrammeIds.length) out.push("programme_choice");
  if (!x.consents.noGuarantee) out.push("no_guarantee");
  if (!filled(i.fullName)) out.push("full_name");
  if (ageOn(i.dateOfBirth, today) === null) out.push("date_of_birth");
  if (!filled(i.sex)) out.push("sex");
  if (!filled(i.nationality)) out.push("nationality");
  if (!filled(i.phone)) out.push("phone");
  if (!filled(i.address)) out.push("address");
  if (!filled(i.region)) out.push("region");
  if (!i.passportToFollow) {
    if (!filled(i.passportNumber) || !filled(i.passportExpiry)) out.push("passport");
    else if (i.passportExpiry < today.toISOString().slice(0, 10)) out.push("passport_expired");
  }
  if (needsGuardian(i.dateOfBirth, today)) {
    if (!personOk(i.guardian)) out.push("guardian_details");
    if (!x.consents.guardian) out.push("guardian_consent");
  }
  const words = wordCount(i.statement);
  if (words < STATEMENT_MIN_WORDS || words > STATEMENT_MAX_WORDS) out.push("statement_length");
  if (!filled(i.fundingPlan)) out.push("funding_plan");
  if (!personOk(i.emergency)) out.push("emergency_contact");
  if (!x.consents.shareWithUniversities) out.push("share_consent");
  for (const d of requiredDocs(x.educationLevel, { fundingDocsAtOffer: x.fundingDocsAtOffer })) {
    const s = x.docs[d] ?? "missing";
    if (s === "missing") out.push(`doc:${d}`);
  }
  if (stage === "pay" && !x.consents.feeTerms) out.push("fee_terms");
  return out;
};

export const emptyOfferInfo = (): OfferInfo => ({
  fullName: "",
  dateOfBirth: "",
  sex: "",
  nationality: "Tanzanian",
  phone: "",
  email: "",
  address: "",
  region: "",
  passportNumber: "",
  passportIssue: "",
  passportExpiry: "",
  passportToFollow: false,
  guardian: null,
  englishMedium: null,
  englishTest: "",
  englishScore: "",
  statement: "",
  fundingPlan: "",
  emergency: null,
});
