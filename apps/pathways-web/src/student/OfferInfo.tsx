// Screen 5: information for offer-letter processing, one section per screen,
// saved as the student goes (locally and to the server).
import {
  DOC_TYPES,
  STATEMENT_MAX_WORDS,
  STATEMENT_MIN_WORDS,
  missingItems,
  needsGuardian,
  requiredDocs,
  wordCount,
  type Consents,
  type DocType,
  type MissingItem,
  type OfferInfo,
  type Person,
} from "@tusome/pathways-core";
import { useEffect, useRef, useState } from "react";
import { docStatuses } from "../backend/shared.ts";
import type { DocRecord, StudentFileDetail } from "../backend/types.ts";
import { useI18n, type Key } from "../i18n/index.tsx";
import { ALLOWED_TYPES, compressImage } from "../lib/image.ts";
import { navigate } from "../lib/router.ts";
import { store } from "../lib/storage.ts";
import { useApp } from "../state.tsx";
import { ActionBar, Check, ErrorText, Field, Loading, Notice, Progress } from "../ui/kit.tsx";
import { REGIONS } from "./Screening.tsx";

const SECTIONS = ["personal", "passport", "guardian", "documents", "english", "statement", "funding", "emergency", "consent", "review"] as const;
type Section = (typeof SECTIONS)[number];

export function useMissingLabel() {
  const { t } = useI18n();
  return (m: MissingItem) => (m.startsWith("doc:") ? t("miss_doc", { doc: t(`doc_${m.slice(4)}` as Key) }) : t(`miss_${m}` as Key));
}

function PersonFields({ value, onChange, withEmail }: { value: Person | null; onChange: (p: Person) => void; withEmail?: boolean }) {
  const { t } = useI18n();
  const v = value ?? { name: "", relationship: "", phone: "", email: "" };
  return (
    <>
      <Field label={t("name")}>
        <input className="input" autoComplete="off" value={v.name} onChange={(e) => onChange({ ...v, name: e.target.value })} />
      </Field>
      <Field label={t("relationship")}>
        <input className="input" value={v.relationship} onChange={(e) => onChange({ ...v, relationship: e.target.value })} />
      </Field>
      <Field label={t("phone")}>
        <input className="input" type="tel" inputMode="tel" value={v.phone} onChange={(e) => onChange({ ...v, phone: e.target.value })} />
      </Field>
      {withEmail && (
        <Field label={`${t("email")} (${t("optional")})`}>
          <input className="input" type="email" inputMode="email" value={v.email ?? ""} onChange={(e) => onChange({ ...v, email: e.target.value })} />
        </Field>
      )}
    </>
  );
}

function DocRow({ requestId, type, doc, maxMb, onChange }: { requestId: string; type: DocType; doc: DocRecord | undefined; maxMb: number; onChange: () => void }) {
  const { t } = useI18n();
  const { backend } = useApp();
  const [pct, setPct] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [lastFile, setLastFile] = useState<File | null>(null);
  const camera = useRef<HTMLInputElement>(null);
  const picker = useRef<HTMLInputElement>(null);

  const upload = async (raw: File | null) => {
    setError(null);
    if (raw) {
      if (!ALLOWED_TYPES.includes(raw.type)) return setError(t("fileType"));
      raw = await compressImage(raw);
      if (raw.size > maxMb * 1024 * 1024) return setError(t("fileTooBig", { mb: maxMb }));
      setLastFile(raw);
    }
    setPct(0);
    try {
      await backend.uploadDocument(requestId, type, raw, setPct);
      setLastFile(null);
      onChange();
    } catch {
      setError(t("uploadFailed"));
    } finally {
      setPct(null);
    }
  };

  const status = doc?.status === "uploaded" ? "uploaded" : doc?.status === "to_follow" ? "toFollow" : "missing";
  return (
    <div className="doc">
      <div>
        <div>{t(`doc_${type}` as Key)}</div>
        <span className={`pill ${status === "uploaded" ? "ok" : status === "toFollow" ? "" : "warn"}`}>{t(status)}</span>
        {pct !== null && <span className="small muted" role="status">{t("uploading", { pct })}</span>}
        {error && (
          <div className="error" role="alert">
            {error}{" "}
            {lastFile && (
              <button className="linkish" onClick={() => upload(lastFile)}>
                {t("retry")}
              </button>
            )}
          </div>
        )}
      </div>
      <div className="actions">
        <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
        <input ref={picker} type="file" accept="image/*,application/pdf" hidden onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
        <button className="btn small" onClick={() => camera.current?.click()} disabled={pct !== null}>
          {t("takePhoto")}
        </button>
        <button className="btn small" onClick={() => picker.current?.click()} disabled={pct !== null}>
          {t("chooseFile")}
        </button>
        {status !== "toFollow" && status !== "uploaded" && (
          <button className="btn small ghost" onClick={() => upload(null)} disabled={pct !== null}>
            {t("toFollow")}
          </button>
        )}
      </div>
    </div>
  );
}

export default function OfferInfoScreen({ section }: { section: string }) {
  const { t, lang, c } = useI18n();
  const { backend, request, patch, config } = useApp();
  const [detail, setDetail] = useState<StudentFileDetail | null>(null);
  const [info, setInfo] = useState<OfferInfo | null>(null);
  const [consents, setConsents] = useState<Consents | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const [tried, setTried] = useState(false);
  const missingLabel = useMissingLabel();
  const sec: Section = (SECTIONS as readonly string[]).includes(section) ? (section as Section) : "personal";
  const draftKey = `info:${request?.id}`;

  const load = async () => {
    if (!request) return;
    const d = await backend.fileDetail(request.id);
    setDetail(d);
    setConsents(d.consents);
    setInfo((cur) => cur ?? store.get<OfferInfo>(draftKey) ?? d.personal);
  };
  useEffect(() => {
    load().catch(setError);
  }, [request?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!request) return null;
  if (!detail || !info || !consents) return error ? <ErrorText error={error} /> : <Loading />;

  const set = (p: Partial<OfferInfo>) => {
    const next = { ...info, ...p };
    setInfo(next);
    store.set(draftKey, next);
  };
  const today = new Date();
  const minor = needsGuardian(info.dateOfBirth, today);
  const level = request.answers.educationLevel ?? "acsee";
  const docs = requiredDocs(level, { fundingDocsAtOffer: detail.fundingDocsAtOffer });
  const docMap = new Map(detail.documents.map((d) => [d.docType, d]));
  const missing = missingItems(
    { chosenProgrammeIds: request.chosenProgrammeIds, info, consents, docs: docStatuses(detail.documents), educationLevel: level, fundingDocsAtOffer: detail.fundingDocsAtOffer },
    "submit",
    today,
  );
  const idx = SECTIONS.indexOf(sec);

  const saveAndGo = async (to: Section | "pay") => {
    setBusy(true);
    setError(null);
    try {
      await backend.savePersonal(request.id, info);
      store.remove(draftKey);
      if (to === "pay") {
        await patch({ infoCompletedAt: request.infoCompletedAt ?? new Date().toISOString() });
        navigate("/pay");
      } else {
        setTried(false);
        navigate(`/info/${to}`);
      }
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };

  const giveConsent = async (kind: "guardian" | "share_universities", value: boolean) => {
    if (!value) return; // Withdrawal is handled by a counsellor; consents are a permanent record.
    await backend.addConsent(request.id, kind, kind === "guardian" ? { givenByName: info.guardian?.name, givenByRelationship: info.guardian?.relationship, lang } : { lang });
    setConsents({ ...consents, [kind === "guardian" ? "guardian" : "shareWithUniversities"]: true });
  };

  let body;
  switch (sec) {
    case "personal":
      body = (
        <>
          <Field label={t("fullName")}>
            <input className="input" autoComplete="name" value={info.fullName} onChange={(e) => set({ fullName: e.target.value })} />
          </Field>
          <Field label={t("dateOfBirth")}>
            <input className="input" type="date" value={info.dateOfBirth} max={today.toISOString().slice(0, 10)} onChange={(e) => set({ dateOfBirth: e.target.value })} />
          </Field>
          <Field label={t("sex")}>
            <select className="input" value={info.sex} onChange={(e) => set({ sex: e.target.value })}>
              <option value="">—</option>
              <option value="female">{t("sex_female")}</option>
              <option value="male">{t("sex_male")}</option>
            </select>
          </Field>
          <Field label={t("nationality")}>
            <input className="input" value={info.nationality} onChange={(e) => set({ nationality: e.target.value })} />
          </Field>
          <Field label={t("phone")}>
            <input className="input" type="tel" inputMode="tel" autoComplete="tel" value={info.phone} onChange={(e) => set({ phone: e.target.value })} />
          </Field>
          <Field label={t("email")}>
            <input className="input" type="email" inputMode="email" autoComplete="email" value={info.email} onChange={(e) => set({ email: e.target.value })} />
          </Field>
          <Field label={t("address")}>
            <input className="input" autoComplete="street-address" value={info.address} onChange={(e) => set({ address: e.target.value })} />
          </Field>
          <Field label={t("region")}>
            <select className="input" value={info.region} onChange={(e) => set({ region: e.target.value })}>
              <option value="">—</option>
              {REGIONS.map((r) => (
                <option key={r}>{r}</option>
              ))}
            </select>
          </Field>
        </>
      );
      break;
    case "passport":
      body = (
        <>
          <Check checked={info.passportToFollow} onChange={(v) => set({ passportToFollow: v })}>
            {t("passportToFollow")}
          </Check>
          {!info.passportToFollow && (
            <>
              <Field label={t("passportNumber")}>
                <input className="input" autoCapitalize="characters" autoComplete="off" value={info.passportNumber} onChange={(e) => set({ passportNumber: e.target.value.toUpperCase() })} />
              </Field>
              <div className="grid2">
                <Field label={t("passportIssue")}>
                  <input className="input" type="date" value={info.passportIssue} onChange={(e) => set({ passportIssue: e.target.value })} />
                </Field>
                <Field label={t("passportExpiry")}>
                  <input className="input" type="date" value={info.passportExpiry} onChange={(e) => set({ passportExpiry: e.target.value })} />
                </Field>
              </div>
            </>
          )}
          <DocRow requestId={request.id} type="passport_bio" doc={docMap.get("passport_bio")} maxMb={config.maxUploadMb} onChange={load} />
        </>
      );
      break;
    case "guardian":
      body = (
        <>
          <Notice kind={minor ? "warn" : "info"}>{minor ? t("guardianRequired") : t("guardianOptional")}</Notice>
          <PersonFields value={info.guardian} onChange={(g) => set({ guardian: g })} withEmail />
          {minor && (
            <Check checked={consents.guardian} onChange={(v) => giveConsent("guardian", v).catch(setError)}>
              {t("guardianConsent")}
            </Check>
          )}
        </>
      );
      break;
    case "documents":
      body = (
        <>
          {detail.fundingDocsAtOffer && <Notice>{t("fundingDocs")}</Notice>}
          <div className="card">
            {docs.filter((d) => d !== "passport_bio").map((d) => (
              <DocRow key={d} requestId={request.id} type={d} doc={docMap.get(d)} maxMb={config.maxUploadMb} onChange={load} />
            ))}
          </div>
        </>
      );
      break;
    case "english":
      body = (
        <>
          <Field label={t("englishMedium")}>
            <select className="input" value={info.englishMedium === null ? "" : info.englishMedium ? "y" : "n"} onChange={(e) => set({ englishMedium: e.target.value === "" ? null : e.target.value === "y" })}>
              <option value="">—</option>
              <option value="y">{t("yes")}</option>
              <option value="n">{t("no")}</option>
            </select>
          </Field>
          <Field label={`${t("englishTest")} (${t("optional")})`}>
            <input className="input" value={info.englishTest} onChange={(e) => set({ englishTest: e.target.value })} />
          </Field>
          <Field label={t("englishScore")}>
            <input className="input" inputMode="decimal" value={info.englishScore} onChange={(e) => set({ englishScore: e.target.value })} />
          </Field>
          {info.englishTest && <DocRow requestId={request.id} type="english_test" doc={docMap.get("english_test")} maxMb={config.maxUploadMb} onChange={load} />}
        </>
      );
      break;
    case "statement": {
      const n = wordCount(info.statement);
      body = (
        <>
          <p className="muted">{t("statementPrompt")}</p>
          <Field label={t("sec_statement")}>
            <textarea className="input" style={{ minHeight: 260 }} value={info.statement} onChange={(e) => set({ statement: e.target.value })} />
          </Field>
          <p className={n >= STATEMENT_MIN_WORDS && n <= STATEMENT_MAX_WORDS ? "small" : "small error"} aria-live="polite">
            {t("words", { n })}
          </p>
        </>
      );
      break;
    }
    case "funding":
      body = (
        <Field label={t("fundingPlan")}>
          <textarea className="input" style={{ minHeight: 120 }} value={info.fundingPlan} onChange={(e) => set({ fundingPlan: e.target.value })} />
        </Field>
      );
      break;
    case "emergency":
      body = <PersonFields value={info.emergency} onChange={(p) => set({ emergency: p })} />;
      break;
    case "consent":
      body = (
        <>
          <ul>
            {detail.programmes.filter((p) => request.chosenProgrammeIds.includes(p.id)).map((p) => (
              <li key={p.id}>{p.universityName}</li>
            ))}
          </ul>
          <Check checked={consents.shareWithUniversities} onChange={(v) => giveConsent("share_universities", v).catch(setError)}>
            {t("shareConsent")}
          </Check>
        </>
      );
      break;
    case "review":
      body = (
        <>
          <div className="card">
            <h2>{t("checklist")}</h2>
            {[...docs, ...DOC_TYPES.filter((d) => !docs.includes(d) && docMap.has(d))].map((d) => {
              const s = docMap.get(d)?.status;
              return (
                <div className="doc" key={d}>
                  <span>{t(`doc_${d}` as Key)}</span>
                  <span className={`pill ${s === "uploaded" ? "ok" : s ? "" : "warn"}`}>{t(s === "uploaded" ? "uploaded" : s ? "toFollow" : "missing")}</span>
                </div>
              );
            })}
          </div>
          {missing.length > 0 ? (
            <Notice kind="warn">
              <strong>{t("stillMissing")}</strong>
              <ul>
                {missing.map((m) => (
                  <li key={m}>{missingLabel(m)}</li>
                ))}
              </ul>
            </Notice>
          ) : (
            <Notice kind="ok">✓</Notice>
          )}
          <p className="small muted">{c("disclosure")}</p>
        </>
      );
  }

  const next = () => {
    setTried(true);
    if (sec === "review") {
      if (missing.length) return;
      return saveAndGo("pay");
    }
    saveAndGo(SECTIONS[idx + 1]);
  };

  return (
    <>
      <Progress step={idx + 1} total={SECTIONS.length} />
      <h1>{sec === "review" ? t("checklist") : t(`sec_${sec}` as Key)}</h1>
      {idx === 0 && <p className="muted small">{t("infoSaved")}</p>}
      {body}
      {tried && sec === "review" && missing.length > 0 && <p className="error">{t("stillMissing")}</p>}
      <ErrorText error={error} />
      <ActionBar
        onBack={() => navigate(idx === 0 ? "/confirm" : `/info/${SECTIONS[idx - 1]}`)}
        onNext={next}
        busy={busy}
        disabled={sec === "review" && missing.length > 0}
        nextLabel={sec === "review" ? t("submitInfo") : undefined}
      />
    </>
  );
}
