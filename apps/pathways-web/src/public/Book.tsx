// Free first consultation: choose a time, give a name and phone, confirm.
// No account needed. One per phone number (enforced by the database).
import { normalizePhone } from "@tusome/pathways-core";
import { useEffect, useState } from "react";
import type { FreeSlot } from "../backend/types.ts";
import { useI18n } from "../i18n/index.tsx";
import { useApp } from "../state.tsx";
import { ActionBar, Check, ErrorText, Field, Loading, Notice, Progress } from "../ui/kit.tsx";

const TZ = "Africa/Dar_es_Salaam";
export const slotDay = (iso: string, lang: "en" | "sw") =>
  new Date(iso).toLocaleDateString(lang === "sw" ? "sw-TZ" : "en-GB", { timeZone: TZ, weekday: "long", day: "numeric", month: "long" });
export const slotTime = (iso: string) => new Date(iso).toLocaleTimeString("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit" });

export default function Book() {
  const { t, c, lang } = useI18n();
  const { backend, config, request } = useApp();
  const [slots, setSlots] = useState<FreeSlot[] | null>(null);
  const [step, setStep] = useState(1);
  const [slot, setSlot] = useState<FreeSlot | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState(request?.contactPhone ?? "");
  const [topic, setTopic] = useState(request?.professionText ?? "");
  const [consent, setConsent] = useState(false);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const load = () => backend.freeSlots().then(setSlots).catch(setError);
  useEffect(() => {
    load();
  }, [backend]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!config.freeConsultation.enabled)
    return (
      <>
        <h1>{t("bookTitle")}</h1>
        <Notice>{t("bookOff")}</Notice>
      </>
    );
  if (!slots) return error ? <ErrorText error={error} /> : <Loading />;
  if (done)
    return (
      <>
        <h1>{t("bookTitle")}</h1>
        <Notice kind="ok">{t("bookDone")}</Notice>
        {slot && (
          <p>
            <strong>
              {slotDay(slot.startsAt, lang)}, {slotTime(slot.startsAt)}
            </strong>{" "}
            · {slot.mode === "online" ? t("online") : t("inPerson")}
          </p>
        )}
        <a className="btn primary block" href="#/start">
          {t("findMyMatch")}
        </a>
      </>
    );

  const e164 = normalizePhone(phone);
  const days = [...new Set(slots.map((s) => slotDay(s.startsAt, lang)))];

  const next = async () => {
    setTried(true);
    setError(null);
    if (step === 1) {
      if (slot) {
        setStep(2);
        setTried(false);
      }
      return;
    }
    if (step === 2) {
      if (name.trim().length >= 2 && e164 && consent) {
        setStep(3);
        setTried(false);
      }
      return;
    }
    setBusy(true);
    try {
      await backend.bookIntro({ slotId: slot!.id, name: name.trim(), phone: e164!, topic: topic.trim(), lang, consentVersion: config.contentVersions[`free_consultation.${lang}`] ?? 1 });
      setDone(true);
    } catch (e) {
      setError(e);
      // The time may have gone: refresh the list and go back to step 1.
      if (e instanceof Error && /booked|available/i.test(e.message)) {
        setSlot(null);
        setStep(1);
        load();
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Progress step={step} total={3} />
      <h1>{t("bookTitle")}</h1>
      {step === 1 && (
        <>
          <p className="muted">{c("free_consultation")}</p>
          <p className="small muted">
            {t("bookMinutes", { n: config.freeConsultation.minutes })} · {t("timeZoneNote")} {t("bookOnePer")}
          </p>
          {slots.length === 0 && <Notice>{t("bookNoSlots")}</Notice>}
          {days.map((d) => (
            <section key={d}>
              <h2>{d}</h2>
              <div className="choices" role="radiogroup" aria-label={d}>
                {slots
                  .filter((s) => slotDay(s.startsAt, lang) === d)
                  .map((s) => (
                    <button type="button" key={s.id} role="radio" aria-checked={slot?.id === s.id} className="choice" onClick={() => setSlot(s)}>
                      <span className="tick" aria-hidden />
                      <span>
                        {slotTime(s.startsAt)}
                        <small>
                          {s.mode === "online" ? t("online") : t("inPerson")}
                          {s.location && ` · ${s.location}`}
                        </small>
                      </span>
                    </button>
                  ))}
              </div>
            </section>
          ))}
          {tried && !slot && slots.length > 0 && <p className="error">{t("required")}</p>}
        </>
      )}
      {step === 2 && (
        <>
          <Field label={t("cbName")} error={tried && name.trim().length < 2 ? t("required") : null}>
            <input className="input" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label={t("phone")} error={tried && !e164 ? t("phoneInvalid") : null}>
            <input className="input" type="tel" inputMode="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
          </Field>
          <Field label={`${t("cbTopic")} (${t("optional")})`}>
            <input className="input" maxLength={300} value={topic} onChange={(e) => setTopic(e.target.value)} />
          </Field>
          <Check checked={consent} onChange={setConsent}>
            {t("bookConsent")}
          </Check>
          {tried && !consent && <p className="error">{t("ackNeeded")}</p>}
        </>
      )}
      {step === 3 && slot && (
        <div className="card">
          <dl className="kv">
            <dt>{t("bookWhen")}</dt>
            <dd>
              {slotDay(slot.startsAt, lang)}, {slotTime(slot.startsAt)} (EAT)
            </dd>
            <dt>{t("bookHow")}</dt>
            <dd>
              {slot.mode === "online" ? t("online") : t("inPerson")}
              {slot.location && ` · ${slot.location}`}
            </dd>
            <dt>{t("cbName")}</dt>
            <dd>{name}</dd>
            <dt>{t("phone")}</dt>
            <dd>{e164}</dd>
          </dl>
          <p className="small muted">{t("bookMinutes", { n: config.freeConsultation.minutes })} · {t("bookOnePer")}</p>
        </div>
      )}
      <ErrorText error={error} />
      <ActionBar
        onBack={step > 1 ? () => setStep(step - 1) : undefined}
        onNext={next}
        busy={busy}
        disabled={step === 1 && slots.length === 0}
        nextLabel={step === 3 ? t("bookConfirm") : undefined}
      />
    </>
  );
}
