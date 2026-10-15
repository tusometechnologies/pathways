// Confirms the phone (SMS code) or email given at the start, so the student
// can come back to the same file from any phone. Until then the file is tied
// to this browser only.
import { useEffect, useState } from "react";
import { useI18n } from "../i18n/index.tsx";
import { useApp } from "../state.tsx";
import { ErrorText, Field, Notice } from "../ui/kit.tsx";

export function LinkContact() {
  const { t } = useI18n();
  const { backend, request } = useApp();
  const [linked, setLinked] = useState<boolean | null>(null);
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [justLinked, setJustLinked] = useState(false);

  useEffect(() => {
    backend.contactLinked().then(setLinked).catch(() => setLinked(null));
  }, [backend]);

  const contact = request?.contactPhone ?? request?.contactEmail ?? null;
  if (justLinked) return <Notice kind="ok">{t("linkedOk")}</Notice>;
  if (linked !== false || !contact) return null;

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };
  const send = () => run(async () => { await backend.sendCode(contact); setSent(true); });
  const verify = () =>
    run(async () => {
      if (!(await backend.verifyCode(contact, code.trim()))) throw new Error(t("errorGeneric"));
      setJustLinked(true);
    });

  return (
    <section className="card" aria-label={t("linkContact")}>
      <h2>{t("linkContact")}</h2>
      {!sent ? (
        <button className="btn" onClick={send} disabled={busy}>
          {t("sendCode")} · {contact}
        </button>
      ) : (
        <>
          <p className="small">{request?.contactPhone ? t("linkContactBody", { phone: contact }) : t("linkContactEmail", { email: contact })}</p>
          <Field label={t("code")}>
            <input className="input" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} />
          </Field>
          {backend.mode === "demo" && <p className="small muted">DEMO: 123456</p>}
          <button className="btn primary" onClick={verify} disabled={busy || code.length < 6}>
            {t("verify")}
          </button>
        </>
      )}
      <ErrorText error={error} />
    </section>
  );
}
