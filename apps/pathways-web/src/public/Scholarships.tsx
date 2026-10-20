// Verified scholarships (source and check date shown; deadline not passed).
// Advisory only: the provider decides, and nothing here is a promise.
import { DESTINATIONS, STUDY_LEVELS, type Scholarship } from "@tusome/pathways-core";
import { useEffect, useState } from "react";
import { useI18n, type Key } from "../i18n/index.tsx";
import { useApp } from "../state.tsx";
import { ErrorText, Loading, Notice } from "../ui/kit.tsx";
import { ScholarshipCard } from "./ScholarshipCard.tsx";

export default function Scholarships() {
  const { t, c } = useI18n();
  const { backend } = useApp();
  const [list, setList] = useState<Scholarship[] | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [country, setCountry] = useState("");
  const [level, setLevel] = useState("");
  useEffect(() => {
    backend.publicScholarships().then(setList).catch(setError);
  }, [backend]);
  if (error) return <ErrorText error={error} />;
  if (!list) return <Loading />;
  const shown = list.filter(
    (s) => (!country || s.country === country || s.country === "ANY") && (!level || s.levels.length === 0 || s.levels.includes(level as Scholarship["levels"][number])),
  );
  return (
    <>
      <h1>{t("schTitle")}</h1>
      <p className="muted">{t("schIntro")}</p>
      <Notice>{c("scholarships_note")}</Notice>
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
      </div>
      {shown.length === 0 && <Notice>{t("schNone")}</Notice>}
      <div className="browse-grid">
        {shown.map((s) => (
          <ScholarshipCard key={s.id} s={s} />
        ))}
      </div>
      <a className="btn primary block" href="#/start">
        {t("findMyMatch")}
      </a>
    </>
  );
}
