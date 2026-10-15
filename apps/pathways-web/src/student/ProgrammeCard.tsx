import { estimateCost, rateFor, type CostEstimate, type ExchangeRate, type Programme, type ScoredProgramme } from "@tusome/pathways-core";
import type { ListedProgramme } from "../backend/types.ts";
import { fmtDate, fmtNum, MONTHS, useI18n, type Key } from "../i18n/index.tsx";

export const costOf = (p: ListedProgramme, rates: ExchangeRate[]): CostEstimate =>
  estimateCost(
    {
      tuitionPerYear: p.tuitionPerYear,
      currency: p.currency,
      durationYears: p.durationYears,
      oneTimeFees: p.oneTimeFees,
      accommodationPerYear: p.accommodationPerYear,
      livingPerYear: p.livingPerYear,
      insurancePerYear: p.insurancePerYear,
      visaTravel: p.visaTravel,
    } as Programme,
    rates,
  );

const roundTzs = (n: number) => fmtNum(Math.round(n / 10_000) * 10_000);

export function ProgrammeCard({
  p,
  scored,
  rates,
  label,
  tz,
  chosen,
  onChoose,
}: {
  p: ListedProgramme;
  scored?: ScoredProgramme;
  rates: ExchangeRate[];
  label?: string;
  tz?: boolean;
  chosen?: boolean;
  onChoose?: () => void;
}) {
  const { t, lang } = useI18n();
  const cost = scored?.cost ?? costOf(p, rates);
  const rate = rateFor(p.currency, rates);
  const local = p.currency.toUpperCase() === "TZS";
  const months = p.intakeMonths.map((m) => MONTHS[lang][m - 1]).join(", ");
  return (
    <article className={`card ${tz ? "tz-card" : "accent"}`} aria-label={`${p.name}, ${p.universityName}`}>
      <div className="spread">
        <span>
          {label && <span className="pill">{label}</span>}
          {p.isDemo && <span className="pill warn">{t("demoCard")}</span>}
        </span>
        {scored && <span className="pill dark">{t("matchScore", { score: scored.score })}</span>}
      </div>
      <h2>{p.name}</h2>
      <p>
        <strong>{p.universityName}</strong>
        <br />
        {p.city}, {t(`country_${p.country}` as Key)}
      </p>
      <p className="small muted">
        {t(`opt_${p.level}` as Key)} · {p.durationYears === 1 ? t("year1") : t("years", { n: p.durationYears })} · {t("taughtIn", { lang: p.language })} · {t("intakes", { months })}
      </p>

      <div className="grid2">
        <div>
          <div className="small muted">{t("tuitionYear")}</div>
          <div className="money">
            {p.currency} {fmtNum(p.tuitionPerYear)}
          </div>
          {!local && (
            <div className="small muted">
              {cost.tuitionPerYearTzs !== null ? `${t("tzsApprox", { amount: roundTzs(cost.tuitionPerYearTzs) })} (${t("rateAsOf", { date: fmtDate(rate?.asOf, lang) })})` : t("noRate")}
            </div>
          )}
        </div>
        <div>
          <div className="small muted">{t("fullCost")}</div>
          {cost.fullCostLocal !== null ? (
            <>
              <div className="money">
                {p.currency} {fmtNum(cost.fullCostLocal)}
              </div>
              {!local && cost.fullCostTzs !== null && <div className="small muted">{t("tzsApprox", { amount: roundTzs(cost.fullCostTzs) })}</div>}
              <div className="small muted">{t("fullCostIncludes")}</div>
            </>
          ) : (
            <p className="small">{t("fullCostPending")}</p>
          )}
        </div>
      </div>
      <p className="small">
        <strong>{t("indicative")}</strong>{" "}
        {p.feeSourceUrl && (
          <>
            {t("feeSource")}:{" "}
            <a href={p.feeSourceUrl} target="_blank" rel="noopener noreferrer">
              {new URL(p.feeSourceUrl).hostname}
            </a>
            , {t("lastChecked", { date: fmtDate(p.feeLastChecked, lang) })} ({p.feeYear})
          </>
        )}
      </p>

      <h3>{t("entryReq")}</h3>
      <p className="small">{p.entrySummary || "—"}</p>
      {scored && (
        <p>
          <span className={`pill ${scored.entryFit === "meets" ? "ok" : scored.entryFit === "likely" ? "" : "warn"}`}>{t(`entry_${scored.entryFit}`)}</span>
        </p>
      )}
      <p className="small">
        {p.recognitionStatus === "recognised" && p.recognitionCheckedOn ? t("recognitionChecked", { date: fmtDate(p.recognitionCheckedOn, lang) }) : t("recognitionPending")}
      </p>

      {scored && scored.reasons.length > 0 && (
        <>
          <h3>{t("whyTitle")}</h3>
          <ul className="reasons">
            {scored.reasons.map((r) => (
              <li key={r.code}>{t(`why_${r.code}` as Key, r.code === "chosen_country" ? { country: t(`country_${p.country}` as Key) } : undefined)}</li>
            ))}
          </ul>
        </>
      )}
      {tz && <p className="small muted">{t("optionTzNote")}</p>}
      {onChoose && (
        <button type="button" className={`btn block ${chosen ? "" : "primary"}`} aria-pressed={chosen} onClick={onChoose} style={{ marginTop: 12 }}>
          {chosen ? `✓ ${t("chosen")}` : t("chooseThis")}
        </button>
      )}
    </article>
  );
}
