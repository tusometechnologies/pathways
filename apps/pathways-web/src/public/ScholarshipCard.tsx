// One scholarship: provider, coverage, eligibility, deadline, source and check date.
import type { Scholarship } from "@tusome/pathways-core";
import { fmtDate, useI18n, type Key } from "../i18n/index.tsx";
import { fieldLabel } from "./facts.ts";

const host = (url: string) => {
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
};

export function ScholarshipCard({ s }: { s: Scholarship }) {
  const { t, lang } = useI18n();
  return (
    <article className="card browse-card">
      <div className="spread">
        <span className="small muted">{t(`country_${s.country}` as Key)}</span>
        <span>
          {s.isDemo && <span className="pill warn">{t("demoCard")}</span>}
          <span className={`pill ${s.coverage === "full" ? "ok" : ""}`}>{t(`cov_${s.coverage}` as Key)}</span>
        </span>
      </div>
      <h3>{s.name}</h3>
      <p className="small">
        {t("schProvider")}: <strong>{s.provider || "—"}</strong>
        {s.amountText && (
          <>
            <br />
            {s.amountText}
          </>
        )}
      </p>
      {s.eligibilitySummary && (
        <p className="small">
          <strong>{t("schEligibility")}:</strong> {s.eligibilitySummary}
        </p>
      )}
      <p className="small">
        <strong>{s.deadline ? t("schCloses", { date: fmtDate(s.deadline, lang) }) : t("schRolling")}</strong>
        {(s.levels.length > 0 || s.fields.length > 0) && (
          <span className="muted">
            {" · "}
            {[...s.levels.map((l) => t(`opt_${l}` as Key)), ...s.fields.map(fieldLabel)].join(", ")}
          </span>
        )}
      </p>
      <p className="small muted">
        {s.sourceUrl && (
          <a href={s.applicationUrl || s.sourceUrl} target="_blank" rel="noopener noreferrer">
            {t("schApply")} ({host(s.applicationUrl || s.sourceUrl)})
          </a>
        )}
        {s.lastChecked && <> · {t("schChecked", { date: fmtDate(s.lastChecked, lang) })}</>}
      </p>
    </article>
  );
}

