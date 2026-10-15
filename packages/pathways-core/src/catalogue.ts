// CSV import/export for the catalogue manager. There is deliberately no
// commission column (rule 1); an import containing one is rejected.

import { parseCsvObjects, toCsv } from "./csv.ts";
import { DESTINATIONS, EDUCATION_LEVELS, STUDY_LEVELS, type Destination, type EducationLevel, type Programme, type StudyLevel, type University } from "./types.ts";

export const PROGRAMME_CSV_COLUMNS = [
  "id",
  "university_id",
  "name",
  "field",
  "level",
  "duration_years",
  "language",
  "intake_months",
  "entry_summary",
  "accepted_prior_levels",
  "max_acsee_division",
  "required_subjects",
  "tuition_per_year",
  "currency",
  "fee_year",
  "one_time_fees",
  "accommodation_per_year",
  "living_per_year",
  "insurance_per_year",
  "visa_travel",
  "fee_source_url",
  "fee_last_checked",
  "fee_verified",
  "quality_score",
  "active",
] as const;

const list = (s: string) => s.split(/[;|]/).map((x) => x.trim()).filter(Boolean);
const optNum = (s: string) => (s.trim() === "" ? null : Number(s));
const bool = (s: string) => /^(true|yes|1|y)$/i.test(s.trim());

export interface ImportRow<T> {
  line: number;
  value?: T;
  errors: string[];
}

export const hasForbiddenColumn = (header: string[]) => header.some((h) => /commission|referral[_ ]?fee|kickback/i.test(h));

export const parseProgrammesCsv = (text: string): { rows: ImportRow<Programme>[]; fatal?: string } => {
  const objs = parseCsvObjects(text);
  const header = Object.keys(objs[0] ?? {});
  if (hasForbiddenColumn(header))
    return { rows: [], fatal: "This file has a commission column. Commission is not stored in the catalogue; remove the column and try again." };
  const rows = objs.map((o, i): ImportRow<Programme> => {
    const errors: string[] = [];
    const level = o.level as StudyLevel;
    if (!STUDY_LEVELS.includes(level)) errors.push(`level must be one of ${STUDY_LEVELS.join(", ")}`);
    const prior = list(o.accepted_prior_levels ?? "") as EducationLevel[];
    if (prior.some((p) => !EDUCATION_LEVELS.includes(p))) errors.push("accepted_prior_levels has an unknown level");
    const months = list(o.intake_months ?? "").map(Number);
    if (!months.length || months.some((m) => !Number.isInteger(m) || m < 1 || m > 12)) errors.push("intake_months must be 1–12, separated by ;");
    const nums: Record<string, number | null> = {};
    for (const k of ["duration_years", "tuition_per_year", "one_time_fees", "accommodation_per_year", "living_per_year", "insurance_per_year", "visa_travel", "quality_score", "max_acsee_division"]) {
      const v = optNum(o[k] ?? "");
      if (v !== null && (!Number.isFinite(v) || v < 0)) errors.push(`${k} must be a number`);
      nums[k] = v;
    }
    if (!nums.duration_years) errors.push("duration_years is required");
    if (nums.tuition_per_year === null) errors.push("tuition_per_year is required");
    if (!/^[A-Z]{3}$/.test((o.currency ?? "").toUpperCase())) errors.push("currency must be a 3-letter code");
    if (!o.name) errors.push("name is required");
    if (!o.university_id) errors.push("university_id is required");
    if (!o.field) errors.push("field is required");
    if (o.fee_last_checked && !/^\d{4}-\d{2}-\d{2}$/.test(o.fee_last_checked)) errors.push("fee_last_checked must be YYYY-MM-DD");
    const verified = bool(o.fee_verified ?? "");
    if (verified && (!o.fee_source_url || !o.fee_last_checked)) errors.push("fee_verified needs fee_source_url and fee_last_checked");
    if (errors.length) return { line: i + 2, errors };
    return {
      line: i + 2,
      errors,
      value: {
        id: o.id || "",
        universityId: o.university_id,
        name: o.name,
        field: o.field.toLowerCase(),
        level,
        durationYears: nums.duration_years!,
        language: o.language || "English",
        intakeMonths: months,
        entry: {
          summary: o.entry_summary ?? "",
          acceptedPriorLevels: prior,
          maxAcseeDivision: nums.max_acsee_division,
          requiredSubjects: list(o.required_subjects ?? ""),
        },
        tuitionPerYear: nums.tuition_per_year!,
        currency: o.currency.toUpperCase(),
        feeYear: o.fee_year ?? "",
        oneTimeFees: nums.one_time_fees,
        accommodationPerYear: nums.accommodation_per_year,
        livingPerYear: nums.living_per_year,
        insurancePerYear: nums.insurance_per_year,
        visaTravel: nums.visa_travel,
        feeSourceUrl: o.fee_source_url || null,
        feeLastChecked: o.fee_last_checked || null,
        feeVerified: verified,
        qualityScore: nums.quality_score,
        active: o.active === undefined || o.active === "" ? true : bool(o.active),
      },
    };
  });
  return { rows };
};

export const programmesToCsv = (ps: Programme[]): string =>
  toCsv(
    [...PROGRAMME_CSV_COLUMNS],
    ps.map((p) => [
      p.id,
      p.universityId,
      p.name,
      p.field,
      p.level,
      p.durationYears,
      p.language,
      p.intakeMonths.join(";"),
      p.entry.summary,
      p.entry.acceptedPriorLevels.join(";"),
      p.entry.maxAcseeDivision ?? "",
      (p.entry.requiredSubjects ?? []).join(";"),
      p.tuitionPerYear,
      p.currency,
      p.feeYear,
      p.oneTimeFees,
      p.accommodationPerYear,
      p.livingPerYear,
      p.insurancePerYear,
      p.visaTravel,
      p.feeSourceUrl,
      p.feeLastChecked,
      p.feeVerified,
      p.qualityScore,
      p.active,
    ]),
  );

export const isDestination = (s: string): s is Destination => (DESTINATIONS as readonly string[]).includes(s);

/** The full university record staff manage; the engine reads the University subset. */
export interface UniversityRecord extends University {
  type: string;
  accreditationEvidence: string;
  recognitionSource: string;
  internationalOfficeContact: string;
  welfareNotes: string;
  /** The university asks for a sponsor letter or bank statement at offer stage. */
  fundingDocsAtOffer: boolean;
}

export const UNIVERSITY_CSV_COLUMNS = [
  "id",
  "name",
  "country",
  "city",
  "type",
  "accreditation_evidence",
  "recognition_status",
  "recognition_checked_on",
  "recognition_source",
  "approved_partner",
  "international_office_contact",
  "welfare_notes",
  "welfare_rating",
  "funding_docs_at_offer",
] as const;

export const parseUniversitiesCsv = (text: string): { rows: ImportRow<UniversityRecord>[]; fatal?: string } => {
  const objs = parseCsvObjects(text);
  if (hasForbiddenColumn(Object.keys(objs[0] ?? {})))
    return { rows: [], fatal: "This file has a commission column. Commission is not stored in the catalogue; remove the column and try again." };
  return {
    rows: objs.map((o, i) => {
      const errors: string[] = [];
      const country = (o.country ?? "").toUpperCase();
      if (!isDestination(country)) errors.push(`country must be one of ${DESTINATIONS.join(", ")}`);
      if (!o.name) errors.push("name is required");
      const status = (o.recognition_status || "pending") as University["recognitionStatus"];
      if (!["recognised", "pending", "not_recognised"].includes(status)) errors.push("recognition_status is not valid");
      if (o.recognition_checked_on && !/^\d{4}-\d{2}-\d{2}$/.test(o.recognition_checked_on)) errors.push("recognition_checked_on must be YYYY-MM-DD");
      if (status === "recognised" && !o.recognition_checked_on) errors.push("recognised needs recognition_checked_on");
      const rating = optNum(o.welfare_rating ?? "");
      if (rating !== null && !(rating >= 0 && rating <= 5)) errors.push("welfare_rating must be 0–5");
      if (errors.length) return { line: i + 2, errors };
      return {
        line: i + 2,
        errors,
        value: {
          id: o.id || "",
          name: o.name,
          country: country as Destination,
          city: o.city ?? "",
          type: o.type ?? "",
          accreditationEvidence: o.accreditation_evidence ?? "",
          recognitionStatus: status,
          recognitionCheckedOn: o.recognition_checked_on || null,
          recognitionSource: o.recognition_source ?? "",
          approvedPartner: bool(o.approved_partner ?? ""),
          internationalOfficeContact: o.international_office_contact ?? "",
          welfareNotes: o.welfare_notes ?? "",
          welfareRating: rating,
          fundingDocsAtOffer: bool(o.funding_docs_at_offer ?? ""),
        },
      };
    }),
  };
};

export const universitiesToCsv = (us: UniversityRecord[]): string =>
  toCsv(
    [...UNIVERSITY_CSV_COLUMNS],
    us.map((u) => [
      u.id,
      u.name,
      u.country,
      u.city,
      u.type,
      u.accreditationEvidence,
      u.recognitionStatus,
      u.recognitionCheckedOn,
      u.recognitionSource,
      u.approvedPartner,
      u.internationalOfficeContact,
      u.welfareNotes,
      u.welfareRating,
      u.fundingDocsAtOffer,
    ]),
  );
