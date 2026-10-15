// Screen 4: summary of the chosen option(s), what happens next, fee terms and
// the no-guarantee acknowledgement (rule 2).
import { useEffect, useState } from "react";
import type { ListedProgramme } from "../backend/types.ts";
import { fmtNum, useI18n } from "../i18n/index.tsx";
import { navigate } from "../lib/router.ts";
import { useApp } from "../state.tsx";
import { ActionBar, Check, ErrorText, Loading, Prose } from "../ui/kit.tsx";
import { costOf } from "./ProgrammeCard.tsx";

export function Confirm() {
  const { t, c, lang } = useI18n();
  const { backend, request, config } = useApp();
  const [progs, setProgs] = useState<ListedProgramme[] | null>(null);
  const [ack, setAck] = useState(false);
  const [tried, setTried] = useState(false);
  const [error, setError] = useState<unknown>(null);

  useEffect(() => {
    if (request) backend.listedProgrammes(request.chosenProgrammeIds).then(setProgs).catch(setError);
  }, [backend, request]);

  if (!request) return null;
  if (!progs) return error ? <ErrorText error={error} /> : <Loading />;

  const costs = progs.map((p) => costOf(p, config.settings.rates).fullCostTzs).filter((x): x is number => x !== null);
  const go = async () => {
    setTried(true);
    if (!ack) return;
    try {
      await backend.addConsent(request.id, "no_guarantee", { lang });
      navigate("/info");
    } catch (e) {
      setError(e);
    }
  };

  return (
    <>
      <h1>{t("confirmTitle")}</h1>
      <div className="card">
        <p>{t("confirmIntro")}</p>
        <ul>
          {progs.map((p) => (
            <li key={p.id}>
              <strong>{p.name}</strong> — {p.universityName}, {p.city}
            </li>
          ))}
        </ul>
        <p>
          {t("totalEstimate")}: <strong>{costs.length ? `≈ TZS ${fmtNum(Math.round(Math.min(...costs) / 10_000) * 10_000)}` : t("fullCostPending")}</strong>
        </p>
        <p className="small">{t("indicative")}</p>
      </div>
      <div className="card">
        <h2>{t("whatNext")}</h2>
        <ol className="steps">
          <li>{t("next1")}</li>
          <li>{t("next2")}</li>
          <li>{t("next3")}</li>
        </ol>
      </div>
      <div className="card">
        <h2>{t("feeTermsTitle")}</h2>
        <Prose text={c("fee_terms")} />
        <p className="small muted">{c("disclosure")}</p>
      </div>
      <Check checked={ack} onChange={setAck}>
        {t("ackNoGuarantee")}
      </Check>
      {tried && !ack && <p className="error">{t("ackNeeded")}</p>}
      <ErrorText error={error} />
      <ActionBar onBack={() => navigate("/results")} onNext={go} />
    </>
  );
}
