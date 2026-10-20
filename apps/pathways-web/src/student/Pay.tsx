// Screen 6: pay the file-opening fee. Mobile money first (USSD push), card second.
import { normalizePhone, type MissingItem } from "@tusome/pathways-core";
import { useEffect, useState } from "react";
import type { Payment, PayMethod } from "../backend/types.ts";
import { fmtDate, fmtNum, useI18n } from "../i18n/index.tsx";
import { navigate } from "../lib/router.ts";
import { useApp } from "../state.tsx";
import { ActionBar, Check, Choice, ErrorText, Field, Loading, Notice, Prose } from "../ui/kit.tsx";
import { useMissingLabel } from "./OfferInfo.tsx";

const METHODS: PayMethod[] = ["mpesa", "mixx", "airtel", "halopesa", "card"];

export function Receipt({ payment, fileNumber }: { payment: Payment; fileNumber: string | null }) {
  const { t, lang, c } = useI18n();
  return (
    <section className="card" aria-label={t("receipt")}>
      <h2>{t("receipt")}</h2>
      <p>
        <strong>TUSOME Technologies Limited</strong>
        <br />
        Dar es Salaam, Tanzania
        {/* [TO FILL] TIN, VRN, postal address and contact details for the receipt. */}
      </p>
      <dl className="kv">
        <dt>{t("receiptNo")}</dt>
        <dd>{payment.receiptNumber}</dd>
        <dt>{t("fileNumber")}</dt>
        <dd>{fileNumber}</dd>
        <dt>{t("date")}</dt>
        <dd>{fmtDate(payment.createdAt, lang)}</dd>
        <dt>{t("description")}</dt>
        <dd>{t("feeDescription")}</dd>
        <dt>{t("amount")}</dt>
        <dd>TZS {fmtNum(payment.amount)}</dd>
        <dt>{t("method")}</dt>
        <dd>
          {t(`method_${payment.method}`)} {payment.providerRef && `· ${payment.providerRef}`}
        </dd>
      </dl>
      <p className="small muted">{t("receiptFiscalNote")}</p>
      <details>
        <summary>{t("feeTermsTitle")}</summary>
        <Prose text={c("fee_terms")} />
      </details>
      <p className="small muted">{c("disclosure")}</p>
      <button className="btn noprint" onClick={() => window.print()}>
        {t("print")}
      </button>
    </section>
  );
}

function Waiting({ paymentId }: { paymentId: string }) {
  const { t } = useI18n();
  const { backend, request, setRequest, config } = useApp();
  const manual = config.paymentsMode === "manual";
  const [p, setP] = useState<Payment | null>(null);
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    let stop = false;
    const started = Date.now();
    const tick = async () => {
      const x = await backend.getPayment(paymentId).catch(() => null);
      if (stop) return;
      setP(x);
      if (x?.status === "success") {
        const r = await backend.myRequest();
        if (r) setRequest(r);
        return;
      }
      if (x?.status === "failed") return;
      if (!manual && Date.now() - started > 120_000) setSlow(true);
      // Manual payments wait for Finance: check every half minute while the page is open.
      setTimeout(tick, manual ? 30_000 : Date.now() - started > 120_000 ? 15_000 : 3000);
    };
    tick();
    return () => {
      stop = true;
    };
  }, [backend, paymentId, setRequest]);

  if (!p) return <Loading />;
  if (p.status === "success")
    return (
      <>
        <Notice kind="ok">
          <strong>{t("paySuccess")}</strong>
        </Notice>
        <Receipt payment={p} fileNumber={request?.fileNumber ?? null} />
        <ActionBar onNext={() => navigate("/file")} nextLabel={t("goToFile")} />
      </>
    );
  if (p.status === "failed")
    return (
      <>
        <Notice kind="bad">
          <strong>{manual ? t("payRejected") : t("payFailed")}</strong> {p.failureReason}
        </Notice>
        <p className="small">{t("payRef", { ref: p.providerRef ?? p.id.slice(0, 8) })}</p>
        <ActionBar onNext={() => navigate("/pay")} nextLabel={manual ? t("payTryAgain") : t("retry")} />
      </>
    );
  if (manual)
    return (
      <>
        <Notice kind="ok">{t("payChecking")}</Notice>
        <p className="small">{t("payRef", { ref: p.providerRef ?? p.id.slice(0, 8) })}</p>
        <a className="btn block" href="#/">
          {t("nav_home")}
        </a>
      </>
    );
  return (
    <>
      <Notice>{p.method === "card" ? t("payWaiting") : t("payPrompt")}</Notice>
      <p role="status">{t("payWaiting")}</p>
      <p className="small">{t("payRef", { ref: p.providerRef ?? p.id.slice(0, 8) })}</p>
      {slow && <Notice kind="warn">{t("payPending")}</Notice>}
    </>
  );
}

export default function PayScreen({ paymentId }: { paymentId: string | null }) {
  const { t, c, lang } = useI18n();
  const { backend, request, config } = useApp();
  const [accept, setAccept] = useState(false);
  const [method, setMethod] = useState<PayMethod>("mpesa");
  const [phone, setPhone] = useState(request?.contactPhone ?? "");
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [blockers, setBlockers] = useState<string[]>([]);
  const [reference, setReference] = useState("");
  const [error, setError] = useState<unknown>(null);
  const missingLabel = useMissingLabel();

  // A reference already waiting for Finance: show its status instead of the form.
  useEffect(() => {
    if (!request || paymentId || config.paymentsMode !== "manual") return;
    backend
      .fileDetail(request.id)
      .then((d) => {
        const waiting = d.payments.find((p) => p.status === "pending");
        if (waiting) navigate(`/pay/${waiting.id}`);
      })
      .catch(() => undefined);
  }, [backend, request?.id, paymentId, config.paymentsMode]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!request) return null;
  if (request.fileNumber && !paymentId) {
    navigate("/file");
    return null;
  }
  if (paymentId) return <Waiting paymentId={paymentId} />;

  const e164 = normalizePhone(phone);
  const manual = config.paymentsMode === "manual";
  const refOk = /^[A-Z0-9]{6,30}$/.test(reference.trim().toUpperCase());
  const pay = async () => {
    setTried(true);
    if (!accept || (method !== "card" && !e164) || (manual && !refOk)) return;
    setBusy(true);
    setError(null);
    try {
      await backend.addConsent(request.id, "fee_terms", { contentKey: "fee_terms", contentVersion: config.contentVersions[`fee_terms.${lang}`] ?? 1, lang });
      const r = await backend.startPayment(request.id, method, method === "card" ? null : e164, manual ? reference.trim().toUpperCase() : undefined);
      if (r.blockers?.length) return setBlockers(r.blockers);
      if (r.error === "reference_used") throw new Error(t("payReferenceUsed"));
      if (r.error === "invalid_reference") throw new Error(t("payReferenceInvalid"));
      if (r.redirectUrl) {
        location.href = r.redirectUrl;
        return;
      }
      if (!r.paymentId) throw new Error(t("payFailed"));
      navigate(`/pay/${r.paymentId}`);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <h1>{t("payTitle")}</h1>
      <div className="card">
        <div className="spread">
          <span>{t("payAmount")}</span>
          <span className="money">TZS {fmtNum(config.fee.amount)}</span>
        </div>
      </div>
      <div className="card">
        <h2>{t("feeTermsTitle")}</h2>
        <Prose text={c("fee_terms")} />
        <p className="small">
          <strong>{t("disclosureTitle")}:</strong> {c("disclosure")}
        </p>
        <Check checked={accept} onChange={setAccept}>
          {t("acceptTerms")}
        </Check>
        {tried && !accept && <p className="error">{t("ackNeeded")}</p>}
      </div>
      {manual && (
        <div className="card accent">
          <h2>{t("payHowTo")}</h2>
          <Prose text={c("manual_payment_instructions")} />
        </div>
      )}
      <h2>{t("payWith")}</h2>
      <Choice<PayMethod>
        label={t("payWith")}
        value={method}
        onChange={setMethod}
        options={METHODS.filter((m) => !manual || m !== "card").map((m) => ({ value: m, label: t(`method_${m}`) }))}
      />
      {method !== "card" && (
        <Field label={manual ? t("payFrom") : t("payPhone")} error={tried && !e164 ? t("phoneInvalid") : null}>
          <input className="input" type="tel" inputMode="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
        </Field>
      )}
      {manual && (
        <Field label={t("payReference")} hint={t("payReferenceHint")} error={tried && !refOk ? t("payReferenceInvalid") : null}>
          <input className="input" autoCapitalize="characters" autoComplete="off" spellCheck={false} value={reference} onChange={(e) => setReference(e.target.value.replace(/\s/g, "").toUpperCase())} />
        </Field>
      )}
      {config.sandbox && !manual && <p className="small muted">{t("sandboxNote")}</p>}
      {blockers.length > 0 && (
        <Notice kind="warn">
          <strong>{t("stillMissing")}</strong>
          <ul>
            {blockers.filter((b) => b !== "already_open").map((b) => (
              <li key={b}>{missingLabel(b as MissingItem)}</li>
            ))}
          </ul>
          <a href="#/info/review">{t("back")}</a>
        </Notice>
      )}
      <ErrorText error={error} />
      <ActionBar onBack={() => navigate("/info/review")} onNext={pay} busy={busy} nextLabel={manual ? t("paySubmitRef") : t("payNow", { amount: fmtNum(config.fee.amount) })} />
    </>
  );
}
