// Destination guides. The facts box is computed from the verified catalogue;
// the guide text is staff-edited content (dest.<country>.guide).
import { DESTINATIONS, rateFor } from "@tusome/pathways-core";
import { useEffect, useState } from "react";
import type { ListedProgramme } from "../backend/types.ts";
import { fmtDate, fmtNum, useI18n, type Key } from "../i18n/index.tsx";
import { navigate } from "../lib/router.ts";
import { useApp } from "../state.tsx";
import { ErrorText, Loading, Notice, Prose } from "../ui/kit.tsx";
import { destinationFacts, fieldLabel, type DestinationFacts } from "./facts.ts";

const millions = (n: number) => (n >= 1_000_000 ? `${(Math.round(n / 100_000) / 10).toLocaleString("en-GB")}M` : fmtNum(n));

function Facts({ f }: { f: DestinationFacts }) {
  const { t, lang } = useI18n();
  const { config } = useApp();
  if (!f.count) return <Notice>{t("destNone")}</Notice>;
  const usd = rateFor("USD", config.settings.rates);
  return (
    <dl className="kv">
      <dt>{t("nav_programmes")}</dt>
      <dd>{t("destProgrammes", { n: f.count })}</dd>
      <dt>{t("tuitionYear")}</dt>
      <dd>
        {f.tuitionLocal
          ? t("destTuitionRange", { min: `${f.tuitionLocal.currency} ${fmtNum(f.tuitionLocal.min)}`, max: `${f.tuitionLocal.currency} ${fmtNum(f.tuitionLocal.max)}` })
          : f.tuitionTzs
            ? t("destTuitionRange", { min: `TZS ${millions(f.tuitionTzs.min)}`, max: `TZS ${millions(f.tuitionTzs.max)}` })
            : "—"}
        {f.tuitionLocal && f.tuitionLocal.currency !== "TZS" && f.tuitionTzs && (
          <div className="small muted">
            ≈ TZS {millions(f.tuitionTzs.min)} – {millions(f.tuitionTzs.max)}
            {usd && ` (${t("rateAsOf", { date: fmtDate(usd.asOf, lang) })})`}
          </div>
        )}
      </dd>
      <dt>{t("destLevels")}</dt>
      <dd>{f.levels.map((l) => t(`opt_${l}` as Key)).join(", ")}</dd>
      <dt>{t("destFields")}</dt>
      <dd>{f.fields.map(fieldLabel).join(", ")}</dd>
      <dt>{t("cmp_feeChecked")}</dt>
      <dd>{fmtDate(f.oldestFeeCheck, lang)}</dd>
    </dl>
  );
}

export default function Destinations({ country }: { country?: string }) {
  const { t, c } = useI18n();
  const { backend, config } = useApp();
  const [all, setAll] = useState<ListedProgramme[] | null>(null);
  const [error, setError] = useState<unknown>(null);
  useEffect(() => {
    backend.browseProgrammes().then(setAll).catch(setError);
  }, [backend]);
  if (error) return <ErrorText error={error} />;
  if (!all) return <Loading />;
  const rates = config.settings.rates;

  if (country && (DESTINATIONS as readonly string[]).includes(country)) {
    const name = t(`country_${country}` as Key);
    return (
      <>
        <p>
          <a href="#/destinations">← {t("destAll")}</a>
        </p>
        <h1>{name}</h1>
        <section className="card accent">
          <h2>{t("destFacts")}</h2>
          <Facts f={destinationFacts(country, all, rates)} />
          <button className="btn block" style={{ marginTop: 12 }} onClick={() => navigate(`/programmes/${country}`)}>
            {t("destSee", { country: name })}
          </button>
        </section>
        {c(`dest.${country}.guide`) && !/\[(TO FILL|VERIFY)/i.test(c(`dest.${country}.guide`)) && (
          <section className="card">
            <Prose text={c(`dest.${country}.guide`)} />
          </section>
        )}
        <button className="btn primary block" onClick={() => navigate("/start")}>
          {t("findMyMatch")}
        </button>
      </>
    );
  }

  return (
    <>
      <h1>{t("destTitle")}</h1>
      <p className="muted">{t("destIntro")}</p>
      <div className="dest-grid">
        {DESTINATIONS.map((d) => {
          const f = destinationFacts(d, all, rates);
          return (
            <a key={d} className="card dest-card" href={`#/destinations/${d}`}>
              <h2>{t(`country_${d}` as Key)}</h2>
              <p className="small">{f.count ? t("destProgrammes", { n: f.count }) : t("destNone")}</p>
              {f.count > 0 && <p className="small muted">{f.levels.map((l) => t(`opt_${l}` as Key)).join(" · ")}</p>}
            </a>
          );
        })}
      </div>
    </>
  );
}
