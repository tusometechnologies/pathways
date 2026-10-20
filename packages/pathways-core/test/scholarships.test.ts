import { describe, expect, it } from "vitest";
import { relevantScholarships, type Scholarship } from "../src/index.ts";
import { OCT_15 } from "./fixtures.ts";

const s = (id: string, over: Partial<Scholarship> = {}): Scholarship => ({
  id, name: id, provider: "P", country: "IN", levels: ["bachelor"], fields: [], coverage: "partial", amountText: "", eligibilitySummary: "",
  deadline: "2026-12-01", applicationUrl: null, sourceUrl: "https://x", lastChecked: "2026-09-01", ...over,
});
const a = { studyLevel: "bachelor" as const, destinations: ["IN" as const], openToAdvice: false };

describe("scholarships", () => {
  it("filters by country, level, field and deadline", () => {
    const list = [
      s("ok"),
      s("other-country", { country: "PL" }),
      s("any-country", { country: "ANY" }),
      s("master", { levels: ["master"] }),
      s("any-level", { levels: [] }),
      s("medicine-only", { fields: ["medicine"] }),
      s("nursing", { fields: ["nursing"] }),
      s("expired", { deadline: "2026-10-14" }),
      s("today", { deadline: "2026-10-15" }),
    ];
    expect(relevantScholarships(a, ["nursing"], list, OCT_15).map((x) => x.id).sort()).toEqual(["any-country", "any-level", "nursing", "ok", "today"]);
    expect(relevantScholarships({ ...a, openToAdvice: true }, ["nursing"], list, OCT_15).map((x) => x.id)).toContain("other-country");
  });
  it("soonest deadline first, rolling last, fuller coverage first on ties", () => {
    const list = [s("rolling", { deadline: null }), s("late", { deadline: "2027-01-01" }), s("soon-partial"), s("soon-full", { coverage: "full" })];
    expect(relevantScholarships(a, [], list, OCT_15).map((x) => x.id)).toEqual(["soon-full", "soon-partial", "late", "rolling"]);
  });
});
