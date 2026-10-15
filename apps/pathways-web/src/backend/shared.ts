import {
  emptyOfferInfo,
  missingItems,
  type Consents,
  type DocStatus,
  type DocType,
  type EducationLevel,
  type OfferInfo,
  type Programme,
  type UniversityRecord,
} from "@tusome/pathways-core";
import type { ConsentEvent, DocRecord, ListedProgramme, StudentRequest } from "./types.ts";

export const toListed = (p: Programme, u: UniversityRecord): ListedProgramme => ({
  id: p.id,
  universityId: u.id,
  universityName: u.name,
  country: u.country,
  city: u.city,
  name: p.name,
  field: p.field,
  level: p.level,
  durationYears: p.durationYears,
  language: p.language,
  intakeMonths: p.intakeMonths,
  entrySummary: p.entry.summary,
  tuitionPerYear: p.tuitionPerYear,
  currency: p.currency,
  feeYear: p.feeYear,
  oneTimeFees: p.oneTimeFees,
  accommodationPerYear: p.accommodationPerYear,
  livingPerYear: p.livingPerYear,
  insurancePerYear: p.insurancePerYear,
  visaTravel: p.visaTravel,
  feeSourceUrl: p.feeSourceUrl,
  feeLastChecked: p.feeLastChecked,
  recognitionStatus: u.recognitionStatus,
  recognitionCheckedOn: u.recognitionCheckedOn,
  fundingDocsAtOffer: u.fundingDocsAtOffer,
  isDemo: !!(p.isDemo || u.isDemo),
});

/** The listed_programmes view, in the shape the matching engine and cards need. */
export const listedFromRow = (r: Record<string, unknown>): ListedProgramme => ({
  id: String(r.id),
  universityId: String(r.university_id),
  universityName: String(r.university_name),
  country: String(r.country),
  city: String(r.city ?? ""),
  name: String(r.name),
  field: String(r.field),
  level: String(r.level),
  durationYears: Number(r.duration_years),
  language: String(r.language),
  intakeMonths: ((r.intake_months as number[]) ?? []).map(Number),
  entrySummary: String(r.entry_summary ?? ""),
  tuitionPerYear: Number(r.tuition_per_year),
  currency: String(r.currency),
  feeYear: String(r.fee_year ?? ""),
  oneTimeFees: r.one_time_fees == null ? null : Number(r.one_time_fees),
  accommodationPerYear: r.accommodation_per_year == null ? null : Number(r.accommodation_per_year),
  livingPerYear: r.living_per_year == null ? null : Number(r.living_per_year),
  insurancePerYear: r.insurance_per_year == null ? null : Number(r.insurance_per_year),
  visaTravel: r.visa_travel == null ? null : Number(r.visa_travel),
  feeSourceUrl: (r.fee_source_url as string) ?? null,
  feeLastChecked: (r.fee_last_checked as string) ?? null,
  recognitionStatus: String(r.recognition_status),
  recognitionCheckedOn: (r.recognition_checked_on as string) ?? null,
  fundingDocsAtOffer: !!r.funding_docs_at_offer,
  isDemo: !!r.is_demo,
});

/** Latest decision per consent kind. */
export const currentConsents = (log: ConsentEvent[]): Consents => {
  const latest = (k: ConsentEvent["kind"]) =>
    [...log].filter((c) => c.kind === k).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]?.granted ?? false;
  return {
    store: latest("store"),
    shareWithUniversities: latest("share_universities"),
    guardian: latest("guardian"),
    feeTerms: latest("fee_terms"),
    noGuarantee: latest("no_guarantee"),
  };
};

export const docStatuses = (docs: DocRecord[]): Partial<Record<DocType, DocStatus>> => {
  const out: Partial<Record<DocType, DocStatus>> = {};
  for (const d of docs) if (out[d.docType] !== "uploaded") out[d.docType] = d.status;
  return out;
};

const TOTAL_CHECKS = 22;

/** Rough completeness of a file for the inbox, 0–100. */
export const completeness = (
  r: StudentRequest,
  info: OfferInfo | null,
  consents: Consents,
  docs: DocRecord[],
  fundingDocsAtOffer: boolean,
): number => {
  if (!r.screeningCompletedAt) return r.professionText ? 5 : 0;
  const missing = missingItems(
    {
      chosenProgrammeIds: r.chosenProgrammeIds,
      info: info ?? emptyOfferInfo(),
      consents,
      docs: docStatuses(docs),
      educationLevel: (r.answers.educationLevel ?? "acsee") as EducationLevel,
      fundingDocsAtOffer,
    },
    "pay",
    new Date(),
  );
  return Math.max(10, Math.round(100 * (1 - missing.length / TOTAL_CHECKS)));
};
