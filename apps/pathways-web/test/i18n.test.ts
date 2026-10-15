import { describe, expect, it } from "vitest";
import { en } from "../src/i18n/en.ts";
import { sw } from "../src/i18n/sw.ts";

describe("interface strings", () => {
  it("Kiswahili has every English key, none empty, same placeholders", () => {
    for (const k of Object.keys(en) as (keyof typeof en)[]) {
      expect(sw[k], k).toBeTruthy();
      const ph = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join();
      expect(ph(sw[k]), k).toBe(ph(en[k]));
    }
  });
  it("no student-facing text promises outcomes (rule 2)", () => {
    const all = [...Object.values(en), ...Object.values(sw)].join(" ").toLowerCase();
    for (const bad of ["guaranteed admission", "guaranteed visa", "only a few places", "places left", "hurry"]) expect(all).not.toContain(bad);
  });
});
