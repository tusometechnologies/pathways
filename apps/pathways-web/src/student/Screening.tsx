// Screen 2: one question per screen. Every answer is saved as soon as the
// student taps Next (locally first, then to the server).
import {
  DESTINATIONS,
  tzsToUsd,
  type BudgetBand,
  type Destination,
  type EducationLevel,
  type LanguagePref,
  type PassportStatus,
  type Payer,
  type ScreeningAnswers,
  type StartPref,
  type StudyLevel,
} from "@tusome/pathways-core";
import { useState } from "react";
import type { Demographics } from "../backend/types.ts";
import { fmtDate, fmtNum, useI18n, type Key } from "../i18n/index.tsx";
import { navigate } from "../lib/router.ts";
import { useApp } from "../state.tsx";
import { ActionBar, Choice, Field, MultiChoice, Progress } from "../ui/kit.tsx";
import { TOTAL_STEPS } from "./Profession.tsx";

export const QUESTION_COUNT = 11;

const REGIONS = [
  "Arusha", "Dar es Salaam", "Dodoma", "Geita", "Iringa", "Kagera", "Katavi", "Kigoma", "Kilimanjaro", "Lindi", "Manyara", "Mara", "Mbeya",
  "Morogoro", "Mtwara", "Mwanza", "Njombe", "Pemba North", "Pemba South", "Pwani", "Rukwa", "Ruvuma", "Shinyanga", "Simiyu", "Singida",
  "Songwe", "Tabora", "Tanga", "Unguja North", "Unguja South", "Unguja Urban West", "Outside Tanzania",
];
export { REGIONS };

const millions = (n: number) => (n >= 1_000_000 ? `${fmtNum(n / 1_000_000)}M` : fmtNum(n));

export const bandLabel = (b: BudgetBand, t: (k: Key, v?: Record<string, string | number>) => string) =>
  b.minTzs === 0 && b.maxTzs !== null
    ? t("band_upTo", { max: millions(b.maxTzs) })
    : b.maxTzs === null
      ? t("band_above", { min: millions(b.minTzs) })
      : t("band_between", { min: millions(b.minTzs), max: millions(b.maxTzs) });

export function Screening({ step }: { step: number }) {
  const { t, lang } = useI18n();
  const { request, patch, config } = useApp();
  const a = (request?.answers ?? {}) as Partial<ScreeningAnswers>;
  const [draft, setDraft] = useState<Partial<ScreeningAnswers>>(a);
  const [demo, setDemo] = useState<Demographics>(request?.demographics ?? {});
  const [tried, setTried] = useState(false);
  const set = (p: Partial<ScreeningAnswers>) => setDraft((d) => ({ ...d, ...p }));
  const maxYear = new Date().getFullYear() + 2;
  const rates = config.settings.rates;
  const usd = rates.find((r) => r.currency === "USD");

  const valid = (): boolean => {
    switch (step) {
      case 1: return !!draft.educationLevel;
      case 2: return !!draft.yearCompleted && draft.yearCompleted >= 1990 && draft.yearCompleted <= maxYear;
      case 3: return draft.resultsPending === true || (draft.subjects?.length ?? 0) > 0;
      case 4: return !!draft.studyLevel;
      case 5: return !!draft.startPref;
      case 6: return (draft.destinations?.length ?? 0) > 0 || !!draft.openToAdvice;
      case 7: return !!draft.budgetBandId;
      case 8: return !!draft.payer;
      case 9: return !!draft.languagePref;
      case 10: return !!draft.passport;
      default: return true;
    }
  };

  const next = async () => {
    setTried(true);
    if (!valid()) return;
    const answers = { ...a, ...draft, subjects: draft.subjects ?? [], resultsPending: !!draft.resultsPending, destinations: draft.destinations ?? [], openToAdvice: !!draft.openToAdvice };
    if (step < QUESTION_COUNT) {
      await patch({ answers });
      setTried(false);
      navigate(`/q/${step + 1}`);
    } else {
      await patch({ answers, demographics: demo, screeningCompletedAt: request?.screeningCompletedAt ?? new Date().toISOString() });
      navigate("/results");
    }
  };
  const back = () => navigate(step === 1 ? "/profession" : `/q/${step - 1}`);
  const err = tried && !valid() ? <p className="error" role="alert">{t("required")}</p> : null;

  let body;
  switch (step) {
    case 1:
      body = (
        <Choice<EducationLevel>
          label={t("q_educationLevel")}
          value={draft.educationLevel}
          onChange={(v) => set({ educationLevel: v })}
          options={(["csee", "acsee", "diploma", "bachelor", "other"] as const).map((v) => ({ value: v, label: t(`opt_${v}`) }))}
        />
      );
      break;
    case 2:
      body = (
        <Field label={t("q_yearCompleted")} error={tried && !valid() ? t("yearInvalid", { max: maxYear }) : null}>
          <input className="input" type="number" inputMode="numeric" min={1990} max={maxYear} value={draft.yearCompleted ?? ""} onChange={(e) => set({ yearCompleted: Number(e.target.value) || undefined })} />
        </Field>
      );
      break;
    case 3:
      body = (
        <>
          <Field label={t("subjectsLabel")} hint={t("subjectsHint")}>
            <input
              className="input"
              value={(draft.subjects ?? []).join(", ")}
              onChange={(e) => set({ subjects: e.target.value.split(",").map((s) => s.trim()).filter(Boolean) })}
              autoCapitalize="characters"
            />
          </Field>
          {draft.educationLevel === "acsee" && !draft.resultsPending && (
            <Field label={t("divisionLabel")}>
              <select className="input" value={draft.acseeDivision ?? ""} onChange={(e) => set({ acseeDivision: (Number(e.target.value) || null) as ScreeningAnswers["acseeDivision"] })}>
                <option value="">—</option>
                {[1, 2, 3, 4].map((n) => (
                  <option key={n} value={n}>
                    {t("division", { n: ["I", "II", "III", "IV"][n - 1] })}
                  </option>
                ))}
              </select>
            </Field>
          )}
          <label className="check">
            <input type="checkbox" checked={!!draft.resultsPending} onChange={(e) => set({ resultsPending: e.target.checked })} />
            <span>{t("resultsPending")}</span>
          </label>
          {err}
        </>
      );
      break;
    case 4:
      body = (
        <Choice<StudyLevel>
          label={t("q_studyLevel")}
          value={draft.studyLevel}
          onChange={(v) => set({ studyLevel: v })}
          options={(["foundation", "diploma", "bachelor", "master"] as const).map((v) => ({ value: v, label: t(`opt_${v}`) }))}
        />
      );
      break;
    case 5:
      body = (
        <Choice<StartPref>
          label={t("q_startPref")}
          value={draft.startPref}
          onChange={(v) => set({ startPref: v })}
          options={(["next", "within_12m", "unsure"] as const).map((v) => ({ value: v, label: t(`opt_${v}`) }))}
        />
      );
      break;
    case 6: {
      const dests = draft.destinations ?? [];
      const values = [...dests, ...(draft.openToAdvice ? (["open"] as const) : [])] as (Destination | "open")[];
      body = (
        <>
          <p className="muted">{t("destinationsHint")}</p>
          <MultiChoice<Destination | "open">
            label={t("q_destinations")}
            values={values}
            onToggle={(v) =>
              v === "open"
                ? set({ openToAdvice: !draft.openToAdvice })
                : set({ destinations: dests.includes(v) ? dests.filter((d) => d !== v) : [...dests, v] })
            }
            options={[...DESTINATIONS.map((d) => ({ value: d, label: t(`country_${d}`) })), { value: "open" as const, label: t("openToAdvice") }]}
          />
        </>
      );
      break;
    }
    case 7:
      body = (
        <>
          <p className="muted">{t("budgetHint")}</p>
          <Choice<string>
            label={t("q_budget")}
            value={draft.budgetBandId}
            onChange={(v) => set({ budgetBandId: v })}
            options={[...config.settings.budgetBands]
              .sort((x, y) => x.minTzs - y.minTzs)
              .map((b) => {
                const top = b.maxTzs ?? b.minTzs;
                const u = tzsToUsd(top, rates);
                return { value: b.id, label: bandLabel(b, t), hint: u ? t("usdApprox", { usd: fmtNum(Math.round(u / 100) * 100) }) : undefined };
              })}
          />
          {usd && <p className="small muted">{t("rateNote", { rate: fmtNum(usd.tzsPerUnit), date: fmtDate(usd.asOf, lang) })}</p>}
        </>
      );
      break;
    case 8:
      body = (
        <Choice<Payer>
          label={t("q_payer")}
          value={draft.payer}
          onChange={(v) => set({ payer: v })}
          options={(["family", "sponsor", "loan", "scholarship_needed", "undecided"] as const).map((v) => ({ value: v, label: t(`opt_${v}`) }))}
        />
      );
      break;
    case 9:
      body = (
        <Choice<LanguagePref>
          label={t("q_languagePref")}
          value={draft.languagePref}
          onChange={(v) => set({ languagePref: v })}
          options={(["english_only", "english_and_other"] as const).map((v) => ({ value: v, label: t(`opt_${v}`) }))}
        />
      );
      break;
    case 10:
      body = (
        <Choice<PassportStatus>
          label={t("q_passport")}
          value={draft.passport}
          onChange={(v) => set({ passport: v })}
          options={(["valid", "applied", "none"] as const).map((v) => ({ value: v, label: t(`opt_${v}`) }))}
        />
      );
      break;
    default:
      body = (
        <>
          <p className="muted">{t("aboutHint")}</p>
          <Field label={t("region")}>
            <select className="input" value={demo.region ?? ""} onChange={(e) => setDemo({ ...demo, region: e.target.value })}>
              <option value="">—</option>
              <option value="prefer_not">{t("preferNotToSay")}</option>
              {REGIONS.map((r) => (
                <option key={r}>{r}</option>
              ))}
            </select>
          </Field>
          <Field label={t("sex")}>
            <select className="input" value={demo.sex ?? ""} onChange={(e) => setDemo({ ...demo, sex: e.target.value })}>
              <option value="">—</option>
              <option value="female">{t("sex_female")}</option>
              <option value="male">{t("sex_male")}</option>
              <option value="prefer_not">{t("preferNotToSay")}</option>
            </select>
          </Field>
          <Field label={t("supportNeeds")} hint={t("supportNeedsHint")}>
            <textarea className="input" style={{ minHeight: 96 }} value={demo.supportNeeds ?? ""} onChange={(e) => setDemo({ ...demo, supportNeeds: e.target.value })} />
          </Field>
        </>
      );
  }

  const titles: Key[] = ["q_educationLevel", "q_yearCompleted", "q_results", "q_studyLevel", "q_startPref", "q_destinations", "q_budget", "q_payer", "q_languagePref", "q_passport", "q_about"];
  return (
    <>
      <Progress step={step + 1} total={TOTAL_STEPS} />
      <h1>{t(titles[step - 1] ?? "q_about")}</h1>
      {body}
      {step !== 3 && step !== 2 && err}
      <ActionBar onBack={back} onNext={next} nextLabel={step === QUESTION_COUNT ? t("seeResults") : undefined} />
    </>
  );
}
