import { DESTINATIONS } from "@tusome/pathways-core";
import { useI18n, type Key } from "../i18n/index.tsx";
import { navigate } from "../lib/router.ts";
import { useApp } from "../state.tsx";
import { Prose } from "../ui/kit.tsx";

/** Where a returning student should continue. */
export const resumePath = (r: NonNullable<ReturnType<typeof useApp>["request"]>): string => {
  if (r.fileNumber) return "/file";
  if (r.infoCompletedAt) return "/pay";
  if (r.optionChosenAt) return "/info";
  if (r.screeningCompletedAt) return "/results";
  if (r.professionText) return "/q/1";
  return "/profession";
};

export function Landing() {
  const { t, c } = useI18n();
  const { request, config } = useApp();
  return (
    <>
      <section className="hero">
        <h1>{t("heroTitle")}</h1>
        <p>{t("heroBody")}</p>
        <p className="muted small">{t("countries")}</p>
        <div className="grid2">
          {request ? (
            <button className="btn primary block" onClick={() => navigate(resumePath(request))}>
              {t("resume")}
            </button>
          ) : (
            <button className="btn primary block" onClick={() => navigate("/start")}>
              {t("start")}
            </button>
          )}
          <button className="btn block" onClick={() => navigate(request?.fileNumber ? "/file" : "/signin")}>
            {t("haveFile")}
          </button>
        </div>
      </section>

      {config.freeConsultation.enabled && (
        <section className="card accent">
          <h2>{t("bookTitle")}</h2>
          <p>{c("free_consultation")}</p>
          <a className="btn block" href="#/book">
            {t("bookTitle")}
          </a>
        </section>
      )}

      <section className="benefits" aria-label={t("appName")}>
        {(["1", "2", "3"] as const).map((n) => (
          <div className="benefit card" key={n}>
            <span className="dot" aria-hidden>
              {n}
            </span>
            <div>
              <h3>{t(`benefit${n}Title` as Key)}</h3>
              <p className="muted">{t(`benefit${n}Body` as Key)}</p>
            </div>
          </div>
        ))}
      </section>

      <section className="card">
        <h2>{t("howTitle")}</h2>
        <ol className="steps">
          <li>{t("how1")}</li>
          <li>{t("how2")}</li>
          <li>{t("how3")}</li>
          <li>{t("how4")}</li>
        </ol>
      </section>

      <section className="card">
        <h2>{t("destTitle")}</h2>
        <div className="chips">
          {DESTINATIONS.map((d) => (
            <a key={d} className="chip" href={`#/destinations/${d}`}>
              {t(`country_${d}` as Key)}
            </a>
          ))}
        </div>
        <div className="grid2">
          <a className="btn block" href="#/programmes">
            {t("browseTitle")}
          </a>
          <a className="btn block" href="#/scholarships">
            {t("schTitle")}
          </a>
        </div>
      </section>

      <section className="card">
        <h2>{t("disclosureTitle")}</h2>
        <p>{c("disclosure")}</p>
        <p>
          <a href="#/faq">{t("faq")}</a> · <a href="#/privacy">{t("privacy")}</a>
        </p>
      </section>
    </>
  );
}

export function InfoPage({ contentKey, title }: { contentKey: string; title: Key }) {
  const { t, c } = useI18n();
  return (
    <article className="card">
      <h1>{t(title)}</h1>
      <Prose text={c(contentKey)} />
      {contentKey === "about" || contentKey === "services" ? (
        <a className="btn primary block" href="#/start">
          {t("findMyMatch")}
        </a>
      ) : (
        <button className="btn" onClick={() => history.back()}>
          {t("back")}
        </button>
      )}
    </article>
  );
}
