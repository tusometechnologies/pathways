// Student file view: answers, documents, match history, consultations,
// university follow-up, payments, consents and stage history.
import { DOC_TYPES, STAGES, needsGuardian, ageOn, whatsappLink, type Stage } from "@tusome/pathways-core";
import { useEffect, useState, type ReactNode } from "react";
import type { Followup, StaffFile } from "../backend/types.ts";
import { fmtDate, fmtNum } from "../i18n/index.tsx";
import { useApp } from "../state.tsx";
import { ErrorText, Field, Loading, Notice } from "../ui/kit.tsx";
import { stageLabel } from "./Inbox.tsx";
import { useStaff } from "./StaffApp.tsx";

const when = (iso: string) => `${fmtDate(iso, "en")} ${new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}`;

const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="card">
    <h2>{title}</h2>
    {children}
  </section>
);

export default function StaffFileView({ id }: { id: string }) {
  const { backend } = useApp();
  const { me, staff } = useStaff();
  const [f, setF] = useState<StaffFile | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [note, setNote] = useState("");
  const [reply, setReply] = useState("");
  const [fu, setFu] = useState<Omit<Followup, "id">>({ kind: "note", eventDate: new Date().toISOString().slice(0, 10), description: "", universityId: null, visibleToStudent: true });

  const load = () => backend.staffFile(id).then(setF).catch(setError);
  useEffect(() => {
    load();
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (error) return <ErrorText error={error} />;
  if (!f) return <Loading />;
  const r = f.request;
  const p = f.personal;
  const a = r.answers;
  const act = (fn: () => Promise<unknown>) => fn().then(load).catch(setError);
  const phone = r.contactPhone || p.phone;
  const wa = phone ? whatsappLink(phone, `TUSOME Pathways — ${r.fileNumber ?? r.ref}`) : null;
  const progName = (pid: string) => f.programmes.find((x) => x.id === pid)?.name ?? pid;
  const age = ageOn(p.dateOfBirth, new Date());

  return (
    <>
      <p>
        <a href="#/staff/inbox">← Requests</a>
      </p>
      <div className="spread">
        <h1>
          {r.fileNumber ?? `Request ${r.ref}`} {r.isDemo && <span className="pill warn">DEMO</span>}
        </h1>
        <div className="row">
          {phone && (
            <a className="btn small" href={`tel:${phone}`}>
              Call
            </a>
          )}
          {wa && (
            <a className="btn small" href={wa} target="_blank" rel="noopener noreferrer">
              WhatsApp
            </a>
          )}
        </div>
      </div>
      {f.alerts.filter((x) => !x.resolvedAt).map((x) => (
        <Notice key={x.id} kind={x.kind === "welfare_keyword" || x.kind === "under_18" ? "bad" : "warn"}>
          {x.message}{" "}
          <button className="linkish" onClick={() => act(() => backend.resolveAlert(x.id))}>
            Resolve
          </button>
        </Notice>
      ))}

      <div className="staff-grid">
        <div>
          <Section title="Stage">
            <div className="row">
              <select className="input" style={{ maxWidth: 260 }} value={r.stage} onChange={(e) => act(() => backend.setStage(id, e.target.value as Stage))} aria-label="Stage">
                {STAGES.map((s) => (
                  <option key={s} value={s} disabled={s === "file_opened" && !r.fileNumber}>
                    {stageLabel(s)}
                  </option>
                ))}
              </select>
              {(me.role === "admin" || me.role === "dri") && (
                <select className="input" style={{ maxWidth: 260 }} value={r.assignedCounsellor ?? ""} onChange={(e) => act(() => backend.assignCounsellor(id, e.target.value || null))} aria-label="Counsellor">
                  <option value="">Unassigned</option>
                  {staff.filter((s) => s.role === "counsellor").map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              )}
            </div>
            <ul className="small">
              {f.stageHistory.map((h, i) => (
                <li key={i}>
                  {when(h.createdAt)}: {h.fromStage ? stageLabel(h.fromStage) : "—"} → {stageLabel(h.toStage)}
                </li>
              ))}
            </ul>
          </Section>

          <Section title="Screening answers">
            <dl className="kv">
              <dt>Profession</dt>
              <dd>
                {r.professionText} {r.fields.length > 0 && <span className="muted">({r.fields.join(", ")})</span>}
              </dd>
              <dt>Education</dt>
              <dd>
                {a.educationLevel} {a.yearCompleted} · {(a.subjects ?? []).join(", ")} {a.acseeDivision ? `· Div ${a.acseeDivision}` : ""} {a.resultsPending ? "· results pending" : ""}
              </dd>
              <dt>Wants</dt>
              <dd>
                {a.studyLevel} · start {a.startPref}
              </dd>
              <dt>Destinations</dt>
              <dd>{[...(a.destinations ?? []), ...(a.openToAdvice ? ["open to advice"] : [])].join(", ")}</dd>
              <dt>Budget band</dt>
              <dd>
                {a.budgetBandId} · payer: {a.payer}
              </dd>
              <dt>Language · passport</dt>
              <dd>
                {a.languagePref} · {a.passport}
              </dd>
              <dt>Region · sex</dt>
              <dd>
                {r.demographics.region || "—"} · {r.demographics.sex || "—"}
              </dd>
              <dt>Support needs</dt>
              <dd>{r.demographics.supportNeeds || "—"}</dd>
              <dt>Lead source</dt>
              <dd>{r.leadSource || "—"}</dd>
            </dl>
          </Section>

          <Section title="Offer-letter details">
            <dl className="kv">
              <dt>Name</dt>
              <dd>{p.fullName || "—"}</dd>
              <dt>Date of birth</dt>
              <dd>
                {p.dateOfBirth || "—"} {age !== null && `(${age})`} {needsGuardian(p.dateOfBirth, new Date()) && p.dateOfBirth && <span className="pill bad">Under 18</span>}
              </dd>
              <dt>Contact</dt>
              <dd>
                {p.phone || r.contactPhone} · {p.email || r.contactEmail}
              </dd>
              <dt>Address</dt>
              <dd>
                {p.address} {p.region && `· ${p.region}`}
              </dd>
              <dt>Passport</dt>
              <dd>{p.passportToFollow ? "To follow" : `${p.passportNumber} (issued ${p.passportIssue || "?"}, expires ${p.passportExpiry || "?"})`}</dd>
              <dt>Guardian</dt>
              <dd>{p.guardian ? `${p.guardian.name} (${p.guardian.relationship}) ${p.guardian.phone}` : "—"}</dd>
              <dt>English</dt>
              <dd>
                {p.englishMedium === null ? "—" : p.englishMedium ? "English-medium" : "Not English-medium"} {p.englishTest && `· ${p.englishTest} ${p.englishScore}`}
              </dd>
              <dt>Funding</dt>
              <dd>{p.fundingPlan || "—"}</dd>
              <dt>Emergency</dt>
              <dd>{p.emergency ? `${p.emergency.name} (${p.emergency.relationship}) ${p.emergency.phone}` : "—"}</dd>
            </dl>
            {p.statement && (
              <details>
                <summary>Personal statement</summary>
                <p style={{ whiteSpace: "pre-wrap" }}>{p.statement}</p>
              </details>
            )}
          </Section>

          <Section title="Documents">
            {DOC_TYPES.map((t) => {
              const d = f.documents.find((x) => x.docType === t);
              if (!d) return null;
              return (
                <div className="doc" key={t}>
                  <span>
                    {stageLabel(t)} <span className={`pill ${d.status === "uploaded" ? "ok" : ""}`}>{d.status === "uploaded" ? "Uploaded" : "To follow"}</span>
                  </span>
                  {d.status === "uploaded" && (
                    <button className="btn small" onClick={async () => window.open(await backend.documentUrl(d.id), "_blank", "noopener")}>
                      View (logged)
                    </button>
                  )}
                </div>
              );
            })}
            {f.documents.length === 0 && <p className="muted">No documents yet.</p>}
            <button className="btn small" onClick={() => act(() => backend.notifyMissingDocs(id))}>
              Send missing-document reminder (SMS/email)
            </button>
            <Field label="Upload offer letter (PDF or photo)">
              <input type="file" accept="application/pdf,image/*" onChange={(e) => e.target.files?.[0] && act(() => backend.uploadOfferLetter(id, e.target.files![0]))} />
            </Field>
          </Section>

          <Section title="Match history">
            {f.matchRuns.length === 0 && <p className="muted">No match runs.</p>}
            {f.matchRuns.map((m) => (
              <details key={m.id}>
                <summary>
                  {when(m.createdAt)} · {m.noMatch ? "no match" : `${m.shown.length} shown`} {m.tanzaniaOption && "+ Tanzania option"} · engine {m.engineVersion}
                </summary>
                <ol>
                  {m.shown.map((s) => (
                    <li key={s.programmeId}>
                      {progName(s.programmeId)} — <strong>{s.score}</strong>
                      <span className="small muted"> ({s.factors.map((x) => `${x.key} ${x.points}`).join(", ")})</span>
                    </li>
                  ))}
                </ol>
                <p className="small muted">
                  {m.excludedCount} excluded by filters{m.fewerBecause.length ? `; main reasons: ${m.fewerBecause.join(", ")}` : ""}.
                </p>
              </details>
            ))}
            <p className="small">Chosen: {r.chosenProgrammeIds.map(progName).join("; ") || "—"} {r.chosenRank && `(first choice: option ${r.chosenRank})`}</p>
            {f.changeRequests.filter((c) => c.status === "pending").map((c) => (
              <Notice key={c.id}>
                Student asks to change programmes to: {c.programmeIds.map(progName).join("; ")}{" "}
                <button className="btn small" onClick={() => act(() => backend.decideChange(c.id, true))}>
                  Approve
                </button>{" "}
                <button className="btn small" onClick={() => act(() => backend.decideChange(c.id, false))}>
                  Decline
                </button>
              </Notice>
            ))}
          </Section>
        </div>

        <div>
          <Section title="Notes (staff only)">
            <textarea className="input" style={{ minHeight: 80 }} value={note} onChange={(e) => setNote(e.target.value)} aria-label="New note" />
            <button className="btn small" disabled={!note.trim()} onClick={() => act(async () => { await backend.addNote(id, note.trim()); setNote(""); })}>
              Add note
            </button>
            {f.notes.map((n) => (
              <p key={n.id} className="small">
                <strong>{n.author}</strong>, {when(n.createdAt)}: {n.body}
              </p>
            ))}
          </Section>

          <Section title="Messages with student">
            <div className="chat">
              {f.messages.map((m) => (
                <div key={m.id} className={`bubble ${m.fromStaff ? "me" : ""}`}>
                  {m.body}
                  <time>{when(m.createdAt)}</time>
                </div>
              ))}
            </div>
            <textarea className="input" style={{ minHeight: 70 }} value={reply} onChange={(e) => setReply(e.target.value)} aria-label="Reply" />
            <button className="btn small" disabled={!reply.trim()} onClick={() => act(async () => { await backend.sendMessage(id, reply.trim(), true); setReply(""); })}>
              Send
            </button>
          </Section>

          <Section title="University follow-up">
            {f.followups.map((x) => (
              <p key={x.id} className="small">
                <strong>{x.eventDate}</strong> {stageLabel(x.kind)}: {x.description} {!x.visibleToStudent && <span className="pill">internal</span>}
              </p>
            ))}
            <div className="grid2">
              <select className="input" value={fu.kind} onChange={(e) => setFu({ ...fu, kind: e.target.value as Followup["kind"] })} aria-label="Kind">
                {["note", "application_submitted", "offer_received", "accepted", "visa_update"].map((k) => (
                  <option key={k} value={k}>
                    {stageLabel(k)}
                  </option>
                ))}
              </select>
              <input className="input" type="date" value={fu.eventDate} onChange={(e) => setFu({ ...fu, eventDate: e.target.value })} aria-label="Date" />
            </div>
            <select className="input" value={fu.universityId ?? ""} onChange={(e) => setFu({ ...fu, universityId: e.target.value || null })} aria-label="University" style={{ marginTop: 8 }}>
              <option value="">University (optional)</option>
              {f.universities.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>
            <input className="input" style={{ marginTop: 8 }} placeholder="What happened" value={fu.description} onChange={(e) => setFu({ ...fu, description: e.target.value })} />
            <label className="check">
              <input type="checkbox" checked={fu.visibleToStudent} onChange={(e) => setFu({ ...fu, visibleToStudent: e.target.checked })} /> Visible to student
            </label>
            <button className="btn small" disabled={!fu.description.trim()} onClick={() => act(async () => { await backend.addFollowup(id, fu); setFu({ ...fu, description: "" }); })}>
              Add follow-up
            </button>
          </Section>

          <Section title="Consultations">
            {f.consultations.length === 0 && <p className="muted">None booked.</p>}
            {f.consultations.map((c) => (
              <p key={c.id} className="small">
                {when(c.startsAt)} · {c.mode} · {c.status}
              </p>
            ))}
          </Section>

          <Section title="Payments">
            {f.payments.length === 0 && <p className="muted">No payments.</p>}
            {f.payments.map((x) => (
              <p key={x.id} className="small">
                {when(x.createdAt)} · TZS {fmtNum(x.amount)} · {x.method} · <span className={`pill ${x.status === "success" ? "ok" : x.status === "pending" ? "warn" : "bad"}`}>{x.status}</span> {x.receiptNumber} {x.providerRef && `· ${x.providerRef}`}
              </p>
            ))}
          </Section>

          <Section title="Consents">
            {f.consentLog.length === 0 && <p className="muted">None recorded.</p>}
            <ul className="small">
              {f.consentLog.map((c, i) => (
                <li key={i}>
                  {when(c.createdAt)} · {stageLabel(c.kind)} {c.granted ? "given" : "withdrawn"} {c.contentVersion ? `(text v${c.contentVersion})` : ""} {c.givenByName && `by ${c.givenByName}`}
                </li>
              ))}
            </ul>
          </Section>
        </div>
      </div>
    </>
  );
}
