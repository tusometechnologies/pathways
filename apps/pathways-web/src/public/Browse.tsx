// Browse every listed programme before screening, filter by country, level
// and field, and compare up to 3 side by side. Same verified data and rules
// as the results cards (indicative fees, source and check date, full cost
// only when complete).
import { DESTINATIONS, STUDY_LEVELS } from "@tusome/pathways-core";
import { useEffect, useMemo, useState } from "react";
import type { ListedProgramme } from "../backend/types.ts";
import { fmtDate, fmtNum, MONTHS, useI18n, type Key } from "../i18n/index.tsx";
import { navigate } from "../lib/router.ts";
import { useApp } from "../state.tsx";
import { costOf } from "../student/ProgrammeCard.tsx";
import { resumePath } from "../student/Landing.tsx";
import { ErrorText, Loading, Notice } from "../ui/kit.tsx";
import { fieldLabel } from "./facts.ts";

const tzs = (n: number | null) => (n === null ? null : fmtNum(Math.round(n / 10_000) * 10_000));

function Compact({ p, inCompare, onCompare, full }: { p: ListedProgramme; inCompare: boolean; onCompare: () => void; full: boolean }) {
  const { t, lang } = useI18n();
  const { config } = useApp();
  const cost = costOf(p, config.settings.rates);
  return (
    <article className="card browse-card">
      <div className="spread">
        <span className="small muted">
          {t(`country_${p.country}` as Key)} · {p.city}
        </span>
        {p.isDemo && <span className="pill warn">{t("demoCard")}</span>}
      </div>
      <h3>{p.name}</h3>
      <p className="small">
        <strong>{p.universityName}</strong>
        <br />
        {t(`opt_${p.level}` as Key)} · {p.durationYears === 1 ? t("year1") : t("years", { n: p.durationYears })} · {t("taughtIn", { lang: p.language })}
      </p>
      <div className="grid2 small">
        <div>
          <div className="muted">{t("tuitionYear")}</div>
          <strong>
            {p.currency} {fmtNum(p.tuitionPerYear)}
          </strong>
          {p.currency !== "TZS" && cost.tuitionPerYearTzs !== null && <div className="muted">{t("tzsApprox", { amount: tzs(cost.tuitionPerYearTzs)! })}</div>}
        </div>
        <div>
          <div className="muted">{t("fullCost")}</div>
          {cost.fullCostLocal !== null ? (
            <strong>
              {p.currency} {fmtNum(cost.fullCostLocal)}
            </strong>
          ) : (
            <span>{t("fullCostPending")}</span>
          )}
        </div>
      </div>
      <p className="small muted">
        {t("indicative")}
        {p.feeLastChecked && (
          <>
            <br />
            {t("cmp_feeChecked")}: {fmtDate(p.feeLastChecked, lang)}
          </>
        )}
      </p>
      <button type="button" className={`btn small ${inCompare ? "" : "ghost"}`} aria-pressed={inCompare} onClick={onCompare} disabled={full && !inCompare}>
        {inCompare ? `✓ ${t("compareAdd")}` : `+ ${t("compareAdd")}`}
      </button>
    </article>
  );
}

function CompareTable({ ps, onRemove }: { ps: ListedProgramme[]; onRemove: (id: string) => void }) {
  const { t, lang } = useI18n();
  const { config } = useApp();
  const rows: [Key, (p: ListedProgramme) => React.ReactNode][] = [
    ["cmp_university", (p) => `${p.universityName}, ${p.city}`],
    ["filterCountry", (p) => t(`country_${p.country}` as Key)],
    ["filterLevel", (p) => t(`opt_${p.level}` as Key)],
    ["cmp_duration", (p) => (p.durationYears === 1 ? t("year1") : t("years", { n: p.durationYears }))],
    ["cmp_language", (p) => p.language],
    ["cmp_intakes", (p) => p.intakeMonths.map((m) => MONTHS[lang][m - 1]).join(", ")],
    ["tuitionYear", (p) => {
      const c = costOf(p, config.settings.rates);
      return `${p.currency} ${fmtNum(p.tuitionPerYear)}${p.currency !== "TZS" && c.tuitionPerYearTzs !== null ? ` (≈ TZS ${tzs(c.tuitionPerYearTzs)})` : ""}`;
    }],
    ["fullCost", (p) => {
      const c = costOf(p, config.settings.rates);
      return c.fullCostLocal === null ? t("fullCostPending") : `${p.currency} ${fmtNum(c.fullCostLocal)}${p.currency !== "TZS" && c.fullCostTzs !== null ? ` (≈ TZS ${tzs(c.fullCostTzs)})` : ""}`;
    }],
    ["entryReq", (p) => p.entrySummary || "—"],
    ["cmp_recognition", (p) => (p.recognitionStatus === "recognised" && p.recognitionCheckedOn ? t("recognitionChecked", { date: fmtDate(p.recognitionCheckedOn, lang) }) : t("recognitionPending"))],
    ["cmp_feeChecked", (p) => fmtDate(p.feeLastChecked, lang)],
  ];
  return (
    <section className="card" id="compare" aria-label={t("compareTitle")}>
      <h2>{t("compareTitle")}</h2>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th scope="col" className="cmp-label">
                {t("cmp_programme")}
              </th>
              {ps.map((p) => (
                <th scope="col" key={p.id} style={{ minWidth: 180, whiteSpace: "normal" }}>
                  {p.name}
                  <div>
                    <button className="linkish small" onClick={() => onRemove(p.id)}>
                      {t("compareRemove")}
                    </button>
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(([k, f]) => (
              <tr key={k}>
                <th scope="row" className="cmp-label">
                  {t(k)}
                </th>
                {ps.map((p) => (
                  <td key={p.id} className="cmp-cell">
                  {f(p)}
                </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="small muted">{t("indicative")}</p>
    </section>
  );
}

export default function Browse({ country: initialCountry }: { country?: string }) {
  const { t, c } = useI18n();
  const { backend, request, config } = useApp();
  const [all, setAll] = useState<ListedProgramme[] | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [country, setCountry] = useState(initialCountry ?? "");
  const [level, setLevel] = useState("");
  const [field, setField] = useState("");
  const [compare, setCompare] = useState<string[]>([]);
  const [showCompare, setShowCompare] = useState(false);

  useEffect(() => {
    backend.browseProgrammes().then(setAll).catch(setError);
  }, [backend]);

  const fields = useMemo(() => [...new Set((all ?? []).map((p) => p.field))].sort(), [all]);
  if (error) return <ErrorText error={error} />;
  if (!all) return <Loading />;

  const shown = all.filter((p) => (!country || p.country === country) && (!level || p.level === level) && (!field || p.field === field));
  const toggle = (id: string) => setCompare((c) => (c.includes(id) ? c.filter((x) => x !== id) : c.length < 3 ? [...c, id] : c));
  const compared = compare.map((id) => all.find((p) => p.id === id)).filter((p): p is ListedProgramme => !!p);
  const regulated = config.professions.some((p) => p.regulated && p.fields.includes(field));

  return (
    <>
      <h1>{t("browseTitle")}</h1>
      <p className="muted">{t("browseIntro")}</p>
      <div className="filters">
        <select className="input" value={country} onChange={(e) => setCountry(e.target.value)} aria-label={t("filterCountry")}>
          <option value="">{t("allCountries")}</option>
          {DESTINATIONS.map((d) => (
            <option key={d} value={d}>
              {t(`country_${d}` as Key)}
            </option>
          ))}
        </select>
        <select className="input" value={level} onChange={(e) => setLevel(e.target.value)} aria-label={t("filterLevel")}>
          <option value="">{t("allLevels")}</option>
          {STUDY_LEVELS.map((l) => (
            <option key={l} value={l}>
              {t(`opt_${l}` as Key)}
            </option>
          ))}
        </select>
        <select className="input" value={field} onChange={(e) => setField(e.target.value)} aria-label={t("filterField")}>
          <option value="">{t("allFields")}</option>
          {fields.map((f) => (
            <option key={f} value={f}>
              {fieldLabel(f)}
            </option>
          ))}
        </select>
      </div>
      <p className="small muted" role="status">
        {t("programmesFound", { n: shown.length })}
      </p>
      {regulated && (
        <Notice kind="warn">
          <strong>{t("regulatedTitle")}.</strong> {c("regulated_notice")}
        </Notice>
      )}
      {shown.length === 0 && <Notice>{t("browseEmpty")}</Notice>}
      <div className="browse-grid">
        {shown.map((p) => (
          <Compact key={p.id} p={p} inCompare={compare.includes(p.id)} onCompare={() => toggle(p.id)} full={compare.length >= 3} />
        ))}
      </div>
      {compare.length >= 3 && <p className="small muted">{t("compareMax")}</p>}
      {showCompare && compared.length > 0 && <CompareTable ps={compared} onRemove={(id) => setCompare((c) => c.filter((x) => x !== id))} />}
      <div className="card accent">
        <p>{t("heroBody")}</p>
        <button className="btn primary block" onClick={() => navigate(request ? resumePath(request) : "/start")}>
          {t("findMyMatch")}
        </button>
      </div>
      {compare.length > 0 && (
        <div className="actionbar">
          <button className="btn back" onClick={() => setCompare([])}>
            {t("clear")}
          </button>
          <button
            className="btn primary"
            onClick={() => {
              setShowCompare(true);
              setTimeout(() => document.getElementById("compare")?.scrollIntoView({ behavior: "smooth" }), 50);
            }}
          >
            {t("compareN", { n: compare.length })}
          </button>
        </div>
      )}
    </>
  );
}
