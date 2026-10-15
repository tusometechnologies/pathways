// Screen 7: the student's file — stage, next action, consultations, messages,
// university follow-up, documents and data rights.
import { PIPELINE, requiredDocs, stageIndex, whatsappLink } from "@tusome/pathways-core";
import { useEffect, useState } from "react";
import type { StudentFileDetail } from "../backend/types.ts";
import { downloadText } from "../lib/download.ts";
import { fmtDate, useI18n, type Key } from "../i18n/index.tsx";
import { navigate } from "../lib/router.ts";
import { useApp } from "../state.tsx";
import { ErrorText, Loading, Notice } from "../ui/kit.tsx";
import { Receipt } from "./Pay.tsx";
import { ProgrammeCard } from "./ProgrammeCard.tsx";
import { resumePath } from "./Landing.tsx";
import { LinkContact } from "./LinkContact.tsx";

const time = (iso: string, lang: "en" | "sw") =>
  `${fmtDate(iso, lang)} ${new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}`;

export default function FileScreen() {
  const { t, lang } = useI18n();
  const { backend, request, setRequest, config } = useApp();
  const [d, setD] = useState<StudentFileDetail | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [msg, setMsg] = useState("");
  const [deleted, setDeleted] = useState(false);

  const load = () => request && backend.fileDetail(request.id).then(setD).catch(setError);
  useEffect(() => {
    load();
  }, [request?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!request) return null;
  if (!d) return error ? <ErrorText error={error} /> : <Loading />;
  const r = d.request;

  if (!r.fileNumber)
    return (
      <>
        <h1>{t("myFile")}</h1>
        <Notice>{t("na_pay")}</Notice>
        <button className="btn primary block" onClick={() => navigate(resumePath(r))}>
          {t("resume")}
        </button>
      </>
    );

  const docs = requiredDocs(r.answers.educationLevel ?? "acsee", { fundingDocsAtOffer: d.fundingDocsAtOffer });
  const docMissing = docs.some((x) => !d.documents.some((doc) => doc.docType === x && doc.status === "uploaded"));
  const offer = d.documents.find((x) => x.docType === "offer_letter");
  const nextAction: Key = offer ? "na_offer" : docMissing ? "na_docs" : "na_wait";
  const paid = d.payments.find((p) => p.status === "success");
  const wa = config.whatsapp ? whatsappLink(config.whatsapp, `${t("fileNumber")}: ${r.fileNumber}`) : null;
  const pendingChange = d.changeRequests.find((c) => c.status === "pending");

  const send = async () => {
    if (!msg.trim()) return;
    await backend.sendMessage(r.id, msg.trim());
    setMsg("");
    load();
  };
  const book = async (slotId: string) => {
    try {
      await backend.bookConsultation(r.id, slotId);
      load();
    } catch (e) {
      setError(e);
    }
  };
  const openDoc = async (id: string) => window.open(await backend.documentUrl(id), "_blank", "noopener");

  return (
    <>
      <h1>{t("myFile")}</h1>
      <div className="card accent">
        <dl className="kv">
          <dt>{t("fileNumber")}</dt>
          <dd>
            <strong>{r.fileNumber}</strong>
          </dd>
          <dt>{t("stage")}</dt>
          <dd>{t(`stage_${r.stage}` as Key)}</dd>
          <dt>{t("nextAction")}</dt>
          <dd>{t(nextAction)}</dd>
        </dl>
        {r.fileValidUntil && <p className="small muted">{t("validUntil", { date: fmtDate(r.fileValidUntil, lang) })}</p>}
      </div>

      <LinkContact />
      <div className="card">
        <ol className="pipeline" aria-label={t("stage")}>
          {PIPELINE.map((s) => (
            <li key={s} className={stageIndex(s) < stageIndex(r.stage) ? "done" : s === r.stage ? "current" : ""} aria-current={s === r.stage ? "step" : undefined}>
              {t(`stage_${s}` as Key)}
              {d.stageHistory.find((h) => h.toStage === s) && <span className="small muted"> · {fmtDate(d.stageHistory.find((h) => h.toStage === s)!.createdAt, lang)}</span>}
            </li>
          ))}
        </ol>
      </div>

      <section className="card">
        <h2>{t("consultations")}</h2>
        {d.consultations.filter((c) => c.status === "booked").map((c) => (
          <p key={c.id}>
            <span className="pill ok">{t("booked")}</span> {time(c.startsAt, lang)} · {c.mode === "online" ? t("online") : t("inPerson")} · {c.location}
          </p>
        ))}
        <h3>{t("bookSession")}</h3>
        {d.slots.length === 0 && <p className="muted">{t("noSlots")}</p>}
        <div className="choices">
          {d.slots.slice(0, 6).map((s) => (
            <button key={s.id} className="choice" onClick={() => book(s.id)}>
              <span>
                {time(s.startsAt, lang)}
                <small>
                  {s.mode === "online" ? t("online") : t("inPerson")} · {s.location}
                </small>
              </span>
            </button>
          ))}
        </div>
      </section>

      <section className="card">
        <div className="spread">
          <h2>{t("messages")}</h2>
          {wa && (
            <a className="btn small" href={wa} target="_blank" rel="noopener noreferrer">
              {t("whatsapp")}
            </a>
          )}
        </div>
        <div className="chat" aria-live="polite">
          {d.messages.map((m) => (
            <div key={m.id} className={`bubble ${m.fromStaff ? "" : "me"}`}>
              {m.body}
              <time>{time(m.createdAt, lang)}</time>
            </div>
          ))}
        </div>
        <label className="sr-only" htmlFor="msg">
          {t("messagePlaceholder")}
        </label>
        <textarea id="msg" className="input" style={{ minHeight: 80 }} placeholder={t("messagePlaceholder")} value={msg} onChange={(e) => setMsg(e.target.value)} />
        <button className="btn primary" style={{ marginTop: 8 }} onClick={send}>
          {t("send")}
        </button>
      </section>

      <section className="card">
        <h2>{t("followUps")}</h2>
        {d.followups.length === 0 ? (
          <p className="muted">{t("noFollowUps")}</p>
        ) : (
          <ul>
            {d.followups.map((f) => (
              <li key={f.id}>
                <strong>{fmtDate(f.eventDate, lang)}</strong> — {f.description}
              </li>
            ))}
          </ul>
        )}
        {offer && (
          <button className="btn" onClick={() => openDoc(offer.id)}>
            {t("doc_offer_letter")} — {t("view")}
          </button>
        )}
      </section>

      <section className="card">
        <h2>{t("checklist")}</h2>
        {docs.map((x) => {
          const doc = d.documents.find((y) => y.docType === x);
          return (
            <div className="doc" key={x}>
              <span>{t(`doc_${x}` as Key)}</span>
              <span className="row">
                <span className={`pill ${doc?.status === "uploaded" ? "ok" : doc ? "" : "warn"}`}>{t(doc?.status === "uploaded" ? "uploaded" : doc ? "toFollow" : "missing")}</span>
                {doc?.status === "uploaded" && (
                  <button className="btn small" onClick={() => openDoc(doc.id)}>
                    {t("view")}
                  </button>
                )}
              </span>
            </div>
          );
        })}
        {docMissing && (
          <a className="btn" href="#/info/documents">
            {t("na_docs")}
          </a>
        )}
      </section>

      <section>
        <h2>{t("myProgrammes")}</h2>
        {d.programmes.filter((p) => r.chosenProgrammeIds.includes(p.id)).map((p) => (
          <ProgrammeCard key={p.id} p={p} rates={config.settings.rates} />
        ))}
        {pendingChange ? (
          <Notice>{t("changePending")}</Notice>
        ) : (
          <button className="btn block" onClick={() => navigate("/results")}>
            {t("changeProgrammes")}
          </button>
        )}
      </section>

      {paid && <Receipt payment={paid} fileNumber={r.fileNumber} />}

      <section className="card">
        <h2>{t("myData")}</h2>
        <div className="grid2">
          <button className="btn" onClick={async () => downloadText(`tusome-my-data-${r.ref}.json`, JSON.stringify(await backend.exportMyData(), null, 2), "application/json")}>
            {t("downloadData")}
          </button>
          <button
            className="btn danger"
            disabled={deleted}
            onClick={async () => {
              await backend.requestDeletion(r.id);
              setDeleted(true);
            }}
          >
            {t("deleteData")}
          </button>
        </div>
        {deleted && <Notice>{t("deleteRequested")}</Notice>}
        <button
          className="linkish"
          onClick={async () => {
            await backend.signOutStudent();
            setRequest(null);
            navigate("/");
          }}
        >
          {t("signOut")}
        </button>
      </section>
      <ErrorText error={error} />
    </>
  );
}
