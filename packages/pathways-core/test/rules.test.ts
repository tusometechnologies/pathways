import { describe, expect, it } from "vitest";
import {
  ageOn,
  emptyOfferInfo,
  entryFit,
  findProfession,
  formatFileNumber,
  missingItems,
  needsGuardian,
  normalizePhone,
  parseFileNumber,
  suggestProfessions,
  validateSettings,
  DEFAULT_SETTINGS,
  type Profession,
  type ReadinessInput,
} from "../src/index.ts";
import { OCT_15, answers } from "./fixtures.ts";

describe("entry fit", () => {
  const req = { summary: "", acceptedPriorLevels: ["acsee" as const], maxAcseeDivision: 3, requiredSubjects: ["Biology"] };
  it("meets / likely / check", () => {
    expect(entryFit(req, answers({ subjects: ["Physics", "Chemistry", "Biology"] }))).toBe("meets");
    expect(entryFit(req, answers({ subjects: ["Physics"] }))).toBe("check");
    expect(entryFit(req, answers({ subjects: ["Biology"], acseeDivision: 4 }))).toBe("check");
    expect(entryFit(req, answers({ subjects: ["Biology"], acseeDivision: null }))).toBe("likely");
    expect(entryFit(req, answers({ subjects: [], resultsPending: true }))).toBe("likely");
    expect(entryFit(req, answers({ educationLevel: "csee", subjects: ["Biology"] }))).toBe("check");
    expect(entryFit({ summary: "Contact university", acceptedPriorLevels: [] }, answers())).toBe("likely");
  });
});

describe("rule 8: under 18 needs a guardian", () => {
  it("computes age on the day", () => {
    expect(ageOn("2008-10-15", OCT_15)).toBe(18);
    expect(ageOn("2008-10-16", OCT_15)).toBe(17);
    expect(ageOn("2008-02-30", OCT_15)).toBeNull();
    expect(needsGuardian("2008-10-16", OCT_15)).toBe(true);
    expect(needsGuardian("2008-10-15", OCT_15)).toBe(false);
    expect(needsGuardian("", OCT_15)).toBe(true);
  });

  const complete = (dob: string): ReadinessInput => ({
    chosenProgrammeIds: ["p1"],
    educationLevel: "acsee",
    info: {
      ...emptyOfferInfo(),
      fullName: "Test Student",
      dateOfBirth: dob,
      sex: "F",
      phone: "+255712000000",
      address: "Test Street",
      region: "Dar es Salaam",
      passportToFollow: true,
      statement: "word ".repeat(200),
      fundingPlan: "Family savings",
      emergency: { name: "Test Contact", relationship: "Aunt", phone: "+255712000001" },
    },
    consents: { store: true, shareWithUniversities: true, guardian: false, feeTerms: true, noGuarantee: true },
    docs: { passport_bio: "to_follow", csee_certificate: "uploaded", acsee_certificate: "uploaded", birth_certificate: "uploaded" },
  });

  it("an adult with complete information can pay", () => {
    expect(missingItems(complete("2005-01-01"), "pay", OCT_15)).toEqual([]);
  });
  it("a minor cannot submit or pay without guardian details and consent", () => {
    const x = complete("2009-06-01");
    expect(missingItems(x, "submit", OCT_15)).toEqual(["guardian_details", "guardian_consent"]);
    x.info.guardian = { name: "Test Parent", relationship: "Mother", phone: "+255712000002" };
    expect(missingItems(x, "pay", OCT_15)).toEqual(["guardian_consent"]);
    x.consents.guardian = true;
    expect(missingItems(x, "pay", OCT_15)).toEqual([]);
  });
  it("payment also needs fee terms; documents can be 'to follow' but not missing", () => {
    const x = complete("2005-01-01");
    x.consents.feeTerms = false;
    delete x.docs.birth_certificate;
    expect(missingItems(x, "submit", OCT_15)).toEqual(["doc:birth_certificate"]);
    expect(missingItems(x, "pay", OCT_15)).toEqual(["doc:birth_certificate", "fee_terms"]);
  });
  it("statement must be 150–400 words; expired passport is flagged", () => {
    const x = complete("2005-01-01");
    x.info.statement = "too short";
    x.info.passportToFollow = false;
    x.info.passportNumber = "TEST123";
    x.info.passportExpiry = "2026-01-01";
    expect(missingItems(x, "submit", OCT_15)).toEqual(["passport_expired", "statement_length"]);
  });
});

describe("professions", () => {
  const list: Profession[] = [
    { id: "doctor", nameEn: "Doctor", nameSw: "Daktari", aliases: ["Medical doctor", "Physician"], fields: ["medicine"], regulated: true },
    { id: "nurse", nameEn: "Nurse", nameSw: "Muuguzi", aliases: [], fields: ["nursing"], regulated: true },
    { id: "swe", nameEn: "Software Engineer", nameSw: "Mhandisi wa Programu", aliases: ["Programmer"], fields: ["computing"], regulated: false },
  ];
  it("matches EN, SW and aliases, ignoring case and punctuation", () => {
    expect(findProfession(" daktari ", list)?.id).toBe("doctor");
    expect(findProfession("Medical-Doctor", list)?.id).toBe("doctor");
    expect(findProfession("pilot", list)).toBeNull();
  });
  it("suggests as the student types", () => {
    expect(suggestProfessions("eng", list, "en").map((p) => p.id)).toEqual(["swe"]);
    expect(suggestProfessions("mu", list, "sw").map((p) => p.id)).toEqual(["nurse", "swe"]); // starts-with before contains
  });
});

describe("misc", () => {
  it("file numbers", () => {
    expect(formatFileNumber(2026, 7)).toBe("SA-2026-007");
    expect(formatFileNumber(2026, 1234)).toBe("SA-2026-1234");
    expect(parseFileNumber("sa-2026-007")).toEqual({ year: 2026, seq: 7 });
  });
  it("phones", () => {
    expect(normalizePhone("0712 345 678")).toBe("+255712345678");
    expect(normalizePhone("0812345678")).toBeNull();
  });
  it("settings validation", () => {
    expect(validateSettings(DEFAULT_SETTINGS)).toEqual([]);
    expect(validateSettings({ ...DEFAULT_SETTINGS, budgetTolerance: 2 })).toHaveLength(1);
    expect(validateSettings({ ...DEFAULT_SETTINGS, weights: { academic: 0, affordability: 0, recognition: 0, destination: 0, quality: 0, welfare: 0 } })).toHaveLength(1);
  });
});
