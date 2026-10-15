// Return to a file from any phone: one-time code to the phone or email given.
import { normalizePhone } from "@tusome/pathways-core";
import { useState } from "react";
import { useI18n } from "../i18n/index.tsx";
import { navigate } from "../lib/router.ts";
import { useApp } from "../state.tsx";
import { ActionBar, ErrorText, Field, Notice } from "../ui/kit.tsx";
import { resumePath } from "./Landing.tsx";

export default function SignIn() {
  const { t } = useI18n();
  const { backend, setRequest } = useApp();
  const [contact, setContact] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [none, setNone] = useState(false);
  const valid = !!normalizePhone(contact) || /^\S+@\S+\.\S+$/.test(contact.trim());

  const next = async () => {
    setError(null);
    setBusy(true);
    try {
      if (!sent) {
        await backend.sendCode(contact);
        setSent(true);
      } else {
        const ok = await backend.verifyCode(contact, code.trim());
        if (!ok) throw new Error(t("errorGeneric"));
        const r = await backend.myRequest();
        if (!r) return setNone(true);
        setRequest(r);
        navigate(resumePath(r));
      }
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <h1>{t("signInTitle")}</h1>
      <p className="muted">{t("signInBody")}</p>
      <Field label={`${t("phone")} / ${t("email")}`}>
        <input className="input" type="text" inputMode="email" autoComplete="tel" value={contact} onChange={(e) => setContact(e.target.value)} disabled={sent} />
      </Field>
      {sent && (
        <Field label={t("code")}>
          <input className="input" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} />
        </Field>
      )}
      {backend.mode === "demo" && sent && <p className="small muted">DEMO: 123456</p>}
      {none && <Notice kind="warn">{t("noFileYet")}</Notice>}
      <ErrorText error={error} />
      <ActionBar onBack={() => navigate("/")} onNext={next} busy={busy} disabled={sent ? code.length < 6 : !valid} nextLabel={sent ? t("verify") : t("sendCode")} />
    </>
  );
}
