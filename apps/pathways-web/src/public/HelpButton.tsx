// Floating help button on public pages: WhatsApp (pre-filled message), call,
// or "call me back" (no account needed; consent recorded; staff alerted).
import { normalizePhone, whatsappLink } from "@tusome/pathways-core";
import { useState } from "react";
import { useI18n } from "../i18n/index.tsx";
import { useApp } from "../state.tsx";
import { Check, ErrorText, Field, Notice } from "../ui/kit.tsx";

export function HelpButton() {
  const { t, c, lang } = useI18n();
  const { backend, config } = useApp();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [time, setTime] = useState("");
  const [topic, setTopic] = useState("");
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [tried, setTried] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const wa = config.whatsapp ? whatsappLink(config.whatsapp, t("waText")) : null;
  const e164 = normalizePhone(phone);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (name.trim().length < 2 || !e164 || !consent) return;
    setBusy(true);
    setError(null);
    try {
      await backend.requestCallback({ name: name.trim(), phone: e164, preferredTime: time, topic: topic.trim(), lang, consentVersion: config.contentVersions[`callback_consent.${lang}`] ?? 1 });
      setDone(true);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="help noprint">
      {open && (
        <div className="help-panel card" role="dialog" aria-label={t("helpTitle")}>
          <div className="spread">
            <h2>{form ? t("cbTitle") : t("helpTitle")}</h2>
            <button className="btn small ghost" onClick={() => setOpen(false)} aria-label={t("close")}>
              ✕
            </button>
          </div>
          {done ? (
            <Notice kind="ok">{t("cbDone")}</Notice>
          ) : form ? (
            <form onSubmit={send}>
              <Field label={t("cbName")} error={tried && name.trim().length < 2 ? t("required") : null}>
                <input className="input" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
              </Field>
              <Field label={t("phone")} error={tried && !e164 ? t("phoneInvalid") : null}>
                <input className="input" type="tel" inputMode="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
              </Field>
              <Field label={t("cbTime")}>
                <select className="input" value={time} onChange={(e) => setTime(e.target.value)}>
                  <option value="">—</option>
                  {t("cbTimes").split("|").map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </Field>
              <Field label={`${t("cbTopic")} (${t("optional")})`}>
                <input className="input" maxLength={300} value={topic} onChange={(e) => setTopic(e.target.value)} />
              </Field>
              <Check checked={consent} onChange={setConsent}>
                {c("callback_consent")}
              </Check>
              {tried && !consent && <p className="error">{t("ackNeeded")}</p>}
              <ErrorText error={error} />
              <button className="btn primary block" disabled={busy}>
                {t("cbSend")}
              </button>
            </form>
          ) : (
            <div className="choices">
              {wa && (
                <a className="btn block" href={wa} target="_blank" rel="noopener noreferrer">
                  {t("chatWhatsApp")}
                </a>
              )}
              {config.whatsapp && (
                <a className="btn block" href={`tel:${config.whatsapp}`}>
                  {t("callUs")}
                </a>
              )}
              {config.freeConsultation.enabled && (
                <a className="btn block" href="#/book" onClick={() => setOpen(false)}>
                  {t("bookTitle")}
                </a>
              )}
              <button className="btn primary block" onClick={() => setForm(true)}>
                {t("callMe")}
              </button>
            </div>
          )}
        </div>
      )}
      <button className="help-fab" onClick={() => setOpen(!open)} aria-expanded={open} aria-label={t("helpTitle")}>
        {open ? "✕" : "?"}
        <span>{t("helpTitle")}</span>
      </button>
    </div>
  );
}
