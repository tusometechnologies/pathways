// Before anything is stored: a contact to return with, how they heard of us,
// and explicit consent to store answers (rule 7).
import { normalizePhone } from "@tusome/pathways-core";
import { useState } from "react";
import { en } from "../i18n/en.ts";
import { useI18n } from "../i18n/index.tsx";
import { navigate } from "../lib/router.ts";
import { useApp } from "../state.tsx";
import { ActionBar, Check, ErrorText, Field } from "../ui/kit.tsx";

export function Start() {
  const { t, lang, c } = useI18n();
  const { backend, setRequest, config } = useApp();
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [source, setSource] = useState("");
  const [consent, setConsent] = useState(false);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const e164 = phone.trim() ? normalizePhone(phone) : null;
  const phoneBad = !!phone.trim() && !e164;
  const emailOk = /^\S+@\S+\.\S+$/.test(email.trim());
  const contactOk = (!!e164 || emailOk) && !phoneBad;
  const sources = t("leadSources").split("|");

  const go = async () => {
    setTried(true);
    if (!contactOk || !consent) return;
    setBusy(true);
    setError(null);
    try {
      const r = await backend.createRequest({
        lang,
        contactPhone: e164,
        contactEmail: emailOk ? email.trim().toLowerCase() : null,
        // Stored in English for analysis, whatever the interface language.
        leadSource: source ? en.leadSources.split("|")[sources.indexOf(source)] ?? source : "",
      });
      await backend.addConsent(r.id, "store", { contentKey: "privacy", contentVersion: config.contentVersions[`privacy.${lang}`] ?? 1, lang });
      setRequest(r);
      navigate("/profession");
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <h1>{t("contactTitle")}</h1>
      <p className="muted">{t("contactBody")}</p>
      <Field label={t("phone")} error={tried && phoneBad ? t("phoneInvalid") : null}>
        <input className="input" type="tel" inputMode="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="0712 345 678" />
      </Field>
      <Field label={t("email")}>
        <input className="input" type="email" inputMode="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
      </Field>
      {tried && !contactOk && !phoneBad && <p className="error">{t("contactNeeded")}</p>}
      <Field label={`${t("leadSource")} (${t("optional")})`}>
        <select className="input" value={source} onChange={(e) => setSource(e.target.value)}>
          <option value="">—</option>
          {sources.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </Field>
      <div className="card">
        <Check checked={consent} onChange={setConsent}>
          {t("consentStore")}{" "}
          <a href="#/privacy" target="_self">
            {t("readPrivacy")}
          </a>
        </Check>
        {tried && !consent && <p className="error">{t("consentStoreNeeded")}</p>}
        <p className="small muted">{c("disclosure")}</p>
      </div>
      <ErrorText error={error} />
      <ActionBar onBack={() => navigate("/")} onNext={go} busy={busy} />
    </>
  );
}
