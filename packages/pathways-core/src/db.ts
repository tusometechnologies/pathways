// Mapping between database rows (snake_case, see the Supabase migrations)
// and the core types. Used by the web app and the Edge Functions.

import type { UniversityRecord } from "./catalogue.ts";
import { DEFAULT_SETTINGS } from "./settings.ts";
import type { MatchSettings, Programme, Profession } from "./types.ts";

type Row = Record<string, unknown>;
const n = (x: unknown): number | null => (x === null || x === undefined || x === "" ? null : Number(x));
const s = (x: unknown): string => (x === null || x === undefined ? "" : String(x));

export const programmeFromRow = (r: Row): Programme => ({
  id: s(r.id),
  universityId: s(r.university_id),
  name: s(r.name),
  field: s(r.field),
  level: r.level as Programme["level"],
  durationYears: Number(r.duration_years),
  language: s(r.language) || "English",
  intakeMonths: ((r.intake_months as number[]) ?? []).map(Number),
  entry: {
    summary: s(r.entry_summary),
    acceptedPriorLevels: (r.accepted_prior_levels as Programme["entry"]["acceptedPriorLevels"]) ?? [],
    maxAcseeDivision: n(r.max_acsee_division),
    requiredSubjects: (r.required_subjects as string[]) ?? [],
  },
  tuitionPerYear: Number(r.tuition_per_year),
  currency: s(r.currency),
  feeYear: s(r.fee_year),
  oneTimeFees: n(r.one_time_fees),
  accommodationPerYear: n(r.accommodation_per_year),
  livingPerYear: n(r.living_per_year),
  insurancePerYear: n(r.insurance_per_year),
  visaTravel: n(r.visa_travel),
  feeSourceUrl: (r.fee_source_url as string) ?? null,
  feeLastChecked: (r.fee_last_checked as string) ?? null,
  feeVerified: !!r.fee_verified,
  qualityScore: n(r.quality_score),
  active: r.active === undefined ? true : !!r.active,
  isDemo: !!r.is_demo,
});

export const programmeToRow = (p: Programme): Row => ({
  ...(p.id ? { id: p.id } : {}),
  university_id: p.universityId,
  name: p.name,
  field: p.field,
  level: p.level,
  duration_years: p.durationYears,
  language: p.language,
  intake_months: p.intakeMonths,
  entry_summary: p.entry.summary,
  accepted_prior_levels: p.entry.acceptedPriorLevels,
  max_acsee_division: p.entry.maxAcseeDivision ?? null,
  required_subjects: p.entry.requiredSubjects ?? [],
  tuition_per_year: p.tuitionPerYear,
  currency: p.currency,
  fee_year: p.feeYear,
  one_time_fees: p.oneTimeFees,
  accommodation_per_year: p.accommodationPerYear,
  living_per_year: p.livingPerYear,
  insurance_per_year: p.insurancePerYear,
  visa_travel: p.visaTravel,
  fee_source_url: p.feeSourceUrl,
  fee_last_checked: p.feeLastChecked,
  fee_verified: p.feeVerified,
  quality_score: p.qualityScore,
  active: p.active,
});

export const universityFromRow = (r: Row): UniversityRecord => ({
  id: s(r.id),
  name: s(r.name),
  country: r.country as UniversityRecord["country"],
  city: s(r.city),
  type: s(r.type),
  accreditationEvidence: s(r.accreditation_evidence),
  recognitionStatus: (r.recognition_status as UniversityRecord["recognitionStatus"]) ?? "pending",
  recognitionCheckedOn: (r.recognition_checked_on as string) ?? null,
  recognitionSource: s(r.recognition_source),
  approvedPartner: !!r.approved_partner,
  internationalOfficeContact: s(r.international_office_contact),
  welfareNotes: s(r.welfare_notes),
  welfareRating: n(r.welfare_rating),
  fundingDocsAtOffer: !!r.funding_docs_at_offer,
  isDemo: !!r.is_demo,
});

export const universityToRow = (u: UniversityRecord): Row => ({
  ...(u.id ? { id: u.id } : {}),
  name: u.name,
  country: u.country,
  city: u.city,
  type: u.type,
  accreditation_evidence: u.accreditationEvidence,
  recognition_status: u.recognitionStatus,
  recognition_checked_on: u.recognitionCheckedOn,
  recognition_source: u.recognitionSource,
  approved_partner: u.approvedPartner,
  international_office_contact: u.internationalOfficeContact,
  welfare_notes: u.welfareNotes,
  welfare_rating: u.welfareRating,
  funding_docs_at_offer: u.fundingDocsAtOffer,
});

export const professionFromRow = (r: Row): Profession => ({
  id: s(r.id),
  nameEn: s(r.name_en),
  nameSw: s(r.name_sw),
  aliases: (r.aliases as string[]) ?? [],
  fields: (r.fields as string[]) ?? [],
  regulated: !!r.regulated,
});

export const professionToRow = (p: Profession): Row => ({
  id: p.id,
  name_en: p.nameEn,
  name_sw: p.nameSw,
  aliases: p.aliases,
  fields: p.fields,
  regulated: p.regulated,
});

/** Settings row 'matching' → MatchSettings, falling back to defaults for anything missing. */
export const settingsFromValue = (v: Partial<MatchSettings> | null | undefined): MatchSettings => ({
  ...DEFAULT_SETTINGS,
  ...(v ?? {}),
  weights: { ...DEFAULT_SETTINGS.weights, ...(v?.weights ?? {}) },
});
