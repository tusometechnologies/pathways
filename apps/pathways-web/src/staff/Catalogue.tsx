// Catalogue manager: universities and programmes, with CSV import/export.
// There is deliberately no commission field here (rule 1).
import {
  DESTINATIONS,
  EDUCATION_LEVELS,
  STUDY_LEVELS,
  isListable,
  parseProgrammesCsv,
  parseUniversitiesCsv,
  programmesToCsv,
  universitiesToCsv,
  type ImportRow,
  type Programme,
  type UniversityRecord,
} from "@tusome/pathways-core";
import { useEffect, useState } from "react";
import { downloadText } from "../lib/download.ts";
import { fmtNum } from "../i18n/index.tsx";
import { useApp } from "../state.tsx";
import { Check, ErrorText, Field, Loading, Notice } from "../ui/kit.tsx";
import ScholarshipsAdmin from "./ScholarshipsAdmin.tsx";
import { useStaff } from "./StaffApp.tsx";

const blankUni = (): UniversityRecord => ({
  id: "", name: "", country: "IN", city: "", type: "", accreditationEvidence: "", recognitionStatus: "pending", recognitionCheckedOn: null,
  recognitionSource: "", approvedPartner: false, internationalOfficeContact: "", welfareNotes: "", welfareRating: null, fundingDocsAtOffer: false,
});

const blankProg = (universityId: string): Programme => ({
  id: "", universityId, name: "", field: "", level: "bachelor", durationYears: 3, language: "English", intakeMonths: [9],
  entry: { summary: "", acceptedPriorLevels: ["acsee"], maxAcseeDivision: null, requiredSubjects: [] },
  tuitionPerYear: 0, currency: "USD", feeYear: "", oneTimeFees: null, accommodationPerYear: null, livingPerYear: null, insurancePerYear: null,
  visaTravel: null, feeSourceUrl: null, feeLastChecked: null, feeVerified: false, qualityScore: null, active: true,
});

const num = (s: string) => (s.trim() === "" ? null : Number(s));
const NumInput = ({ label, value, onChange }: { label: string; value: number | null; onChange: (v: number | null) => void }) => (
  <Field label={label}>
    <input className="input" inputMode="decimal" value={value ?? ""} onChange={(e) => onChange(num(e.target.value))} />
  </Field>
);

function UniversityForm({ value, onSave, onCancel }: { value: UniversityRecord; onSave: (u: UniversityRecord) => void; onCancel: () => void }) {
  const [u, setU] = useState(value);
  const set = (p: Partial<UniversityRecord>) => setU({ ...u, ...p });
  return (
    <div className="card">
      <h2>{u.id ? "Edit university" : "New university"}</h2>
      <div className="grid2">
        <Field label="Name">
          <input className="input" value={u.name} onChange={(e) => set({ name: e.target.value })} />
        </Field>
        <Field label="Country">
          <select className="input" value={u.country} onChange={(e) => set({ country: e.target.value as UniversityRecord["country"] })}>
            {DESTINATIONS.map((d) => (
              <option key={d}>{d}</option>
            ))}
          </select>
        </Field>
        <Field label="City">
          <input className="input" value={u.city} onChange={(e) => set({ city: e.target.value })} />
        </Field>
        <Field label="Type">
          <input className="input" value={u.type} onChange={(e) => set({ type: e.target.value })} />
        </Field>
        <Field label="Recognition in Tanzania">
          <select className="input" value={u.recognitionStatus} onChange={(e) => set({ recognitionStatus: e.target.value as UniversityRecord["recognitionStatus"] })}>
            <option value="pending">Check pending</option>
            <option value="recognised">Recognised (checked)</option>
            <option value="not_recognised">Not recognised</option>
          </select>
        </Field>
        <Field label="Recognition checked on">
          <input className="input" type="date" value={u.recognitionCheckedOn ?? ""} onChange={(e) => set({ recognitionCheckedOn: e.target.value || null })} />
        </Field>
        <Field label="Recognition source (e.g. TCU/NACTVET reference)">
          <input className="input" value={u.recognitionSource} onChange={(e) => set({ recognitionSource: e.target.value })} />
        </Field>
        <Field label="Accreditation evidence">
          <input className="input" value={u.accreditationEvidence} onChange={(e) => set({ accreditationEvidence: e.target.value })} />
        </Field>
        <Field label="International office contact">
          <input className="input" value={u.internationalOfficeContact} onChange={(e) => set({ internationalOfficeContact: e.target.value })} />
        </Field>
        <NumInput label="Support and welfare rating (0–5, from due diligence)" value={u.welfareRating} onChange={(v) => set({ welfareRating: v })} />
      </div>
      <Field label="Welfare notes (staff only)">
        <textarea className="input" style={{ minHeight: 80 }} value={u.welfareNotes} onChange={(e) => set({ welfareNotes: e.target.value })} />
      </Field>
      <Check checked={u.fundingDocsAtOffer} onChange={(v) => set({ fundingDocsAtOffer: v })}>
        Asks for a sponsor letter or bank statement at offer stage
      </Check>
      <Check checked={u.approvedPartner} onChange={(v) => set({ approvedPartner: v })}>
        Approved for listing (approved_partner). Programmes are shown to students only when this is on.
      </Check>
      <div className="row">
        <button className="btn primary" onClick={() => onSave(u)} disabled={!u.name}>
          Save
        </button>
        <button className="btn" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </div>
  );
}

function ProgrammeForm({ value, universities, onSave, onCancel }: { value: Programme; universities: UniversityRecord[]; onSave: (p: Programme) => void; onCancel: () => void }) {
  const [p, setP] = useState(value);
  const set = (x: Partial<Programme>) => setP({ ...p, ...x });
  const setEntry = (x: Partial<Programme["entry"]>) => setP({ ...p, entry: { ...p.entry, ...x } });
  const verifiedOk = !p.feeVerified || (!!p.feeSourceUrl && !!p.feeLastChecked);
  return (
    <div className="card">
      <h2>{p.id ? "Edit programme" : "New programme"}</h2>
      <div className="grid2">
        <Field label="University">
          <select className="input" value={p.universityId} onChange={(e) => set({ universityId: e.target.value })}>
            {universities.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Programme name">
          <input className="input" value={p.name} onChange={(e) => set({ name: e.target.value })} />
        </Field>
        <Field label="Field of study code" hint="Must match the profession mapping, e.g. nursing, medicine, computing">
          <input className="input" value={p.field} onChange={(e) => set({ field: e.target.value.trim().toLowerCase() })} />
        </Field>
        <Field label="Level">
          <select className="input" value={p.level} onChange={(e) => set({ level: e.target.value as Programme["level"] })}>
            {STUDY_LEVELS.map((l) => (
              <option key={l}>{l}</option>
            ))}
          </select>
        </Field>
        <NumInput label="Duration (years)" value={p.durationYears} onChange={(v) => set({ durationYears: v ?? 0 })} />
        <Field label="Language of instruction">
          <input className="input" value={p.language} onChange={(e) => set({ language: e.target.value })} />
        </Field>
        <Field label="Intake months (1–12, comma-separated)">
          <input className="input" value={p.intakeMonths.join(", ")} onChange={(e) => set({ intakeMonths: e.target.value.split(",").map((x) => Number(x.trim())).filter((x) => x >= 1 && x <= 12) })} />
        </Field>
        <NumInput label="Programme quality evidence (0–100)" value={p.qualityScore} onChange={(v) => set({ qualityScore: v })} />
      </div>
      <h3>Entry requirements</h3>
      <Field label="Summary shown to students">
        <input className="input" value={p.entry.summary} onChange={(e) => setEntry({ summary: e.target.value })} />
      </Field>
      <div className="grid2">
        <Field label="Accepted prior levels (comma-separated)" hint={EDUCATION_LEVELS.join(", ")}>
          <input className="input" value={p.entry.acceptedPriorLevels.join(", ")} onChange={(e) => setEntry({ acceptedPriorLevels: e.target.value.split(",").map((x) => x.trim()).filter((x): x is Programme["entry"]["acceptedPriorLevels"][number] => (EDUCATION_LEVELS as readonly string[]).includes(x)) })} />
        </Field>
        <NumInput label="Worst ACSEE division accepted (1–4)" value={p.entry.maxAcseeDivision ?? null} onChange={(v) => setEntry({ maxAcseeDivision: v })} />
        <Field label="Required subjects (comma-separated)">
          <input className="input" value={(p.entry.requiredSubjects ?? []).join(", ")} onChange={(e) => setEntry({ requiredSubjects: e.target.value.split(",").map((x) => x.trim()).filter(Boolean) })} />
        </Field>
      </div>
      <h3>Fees and costs (in the published currency)</h3>
      <div className="grid2">
        <NumInput label="Tuition per year" value={p.tuitionPerYear} onChange={(v) => set({ tuitionPerYear: v ?? 0 })} />
        <Field label="Currency (3 letters)">
          <input className="input" value={p.currency} maxLength={3} onChange={(e) => set({ currency: e.target.value.toUpperCase() })} />
        </Field>
        <Field label="Fee year">
          <input className="input" value={p.feeYear} onChange={(e) => set({ feeYear: e.target.value })} />
        </Field>
        <NumInput label="One-time fees" value={p.oneTimeFees} onChange={(v) => set({ oneTimeFees: v })} />
        <NumInput label="Accommodation per year" value={p.accommodationPerYear} onChange={(v) => set({ accommodationPerYear: v })} />
        <NumInput label="Living costs per year" value={p.livingPerYear} onChange={(v) => set({ livingPerYear: v })} />
        <NumInput label="Insurance per year" value={p.insurancePerYear} onChange={(v) => set({ insurancePerYear: v })} />
        <NumInput label="Visa and travel (one-time)" value={p.visaTravel} onChange={(v) => set({ visaTravel: v })} />
        <Field label="Fee source URL">
          <input className="input" type="url" value={p.feeSourceUrl ?? ""} onChange={(e) => set({ feeSourceUrl: e.target.value || null })} />
        </Field>
        <Field label="Fee last checked">
          <input className="input" type="date" value={p.feeLastChecked ?? ""} onChange={(e) => set({ feeLastChecked: e.target.value || null })} />
        </Field>
      </div>
      <p className="small muted">The full cost of study is shown to students only when all cost lines are filled in; otherwise they are told the counsellor will provide it.</p>
      <Check checked={p.feeVerified} onChange={(v) => set({ feeVerified: v })}>
        Fees verified against the source (fee_verified)
      </Check>
      {!verifiedOk && <p className="error">Verified fees need a source URL and a "last checked" date.</p>}
      <Check checked={p.active} onChange={(v) => set({ active: v })}>
        Active
      </Check>
      <div className="row">
        <button className="btn primary" onClick={() => onSave(p)} disabled={!p.name || !p.field || !verifiedOk || !p.intakeMonths.length}>
          Save
        </button>
        <button className="btn" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </div>
  );
}

function Importer<T>({ label, parse, save }: { label: string; parse: (text: string) => { rows: ImportRow<T>[]; fatal?: string }; save: (rows: T[]) => Promise<void> }) {
  const [result, setResult] = useState<{ rows: ImportRow<T>[]; fatal?: string } | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const ok = result?.rows.filter((r) => r.value) ?? [];
  const bad = result?.rows.filter((r) => r.errors.length) ?? [];
  return (
    <details className="card">
      <summary>Import {label} from CSV</summary>
      <p className="small muted">Use the export as a template. Rows with an ID update existing records; rows without one are added.</p>
      <input type="file" accept=".csv,text/csv" onChange={async (e) => { setDone(null); const f = e.target.files?.[0]; if (f) setResult(parse(await f.text())); }} />
      {result?.fatal && <Notice kind="bad">{result.fatal}</Notice>}
      {bad.length > 0 && (
        <Notice kind="warn">
          {bad.length} row(s) have errors and will be skipped:
          <ul className="small">
            {bad.slice(0, 20).map((r) => (
              <li key={r.line}>
                Line {r.line}: {r.errors.join("; ")}
              </li>
            ))}
          </ul>
        </Notice>
      )}
      {ok.length > 0 && !done && (
        <button className="btn primary" onClick={() => save(ok.map((r) => r.value!)).then(() => setDone(`${ok.length} imported.`))}>
          Import {ok.length} valid row(s)
        </button>
      )}
      {done && <Notice kind="ok">{done}</Notice>}
    </details>
  );
}

export default function Catalogue() {
  const { backend, config } = useApp();
  const { me } = useStaff();
  const canEdit = me.role === "admin" || me.role === "dri";
  const [tab, setTab] = useState<"programmes" | "universities" | "scholarships">(me.scholarshipEditor && !canEdit ? "scholarships" : "programmes");
  const [unis, setUnis] = useState<UniversityRecord[] | null>(null);
  const [progs, setProgs] = useState<Programme[] | null>(null);
  const [editU, setEditU] = useState<UniversityRecord | null>(null);
  const [editP, setEditP] = useState<Programme | null>(null);
  const [filter, setFilter] = useState("");
  const [error, setError] = useState<unknown>(null);

  const load = () => Promise.all([backend.universities().then(setUnis), backend.programmes().then(setProgs)]).catch(setError);
  useEffect(() => {
    load();
  }, [backend]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!unis || !progs) return error ? <ErrorText error={error} /> : <Loading />;
  const uniById = new Map(unis.map((u) => [u.id, u]));
  const save = (fn: () => Promise<void>) => fn().then(() => { setEditU(null); setEditP(null); return load(); }).catch(setError);
  const f = filter.toLowerCase();

  return (
    <>
      <h1>Catalogue</h1>
      <p className="muted small">
        Only programmes that are active, fee-verified (with a source and a check date) at an approved university are shown to students. Never enter commission
        information here: it is not part of matching.
      </p>
      <div className="row" role="tablist">
        <button className="btn small" role="tab" aria-selected={tab === "programmes"} onClick={() => setTab("programmes")}>
          Programmes ({progs.length})
        </button>
        <button className="btn small" role="tab" aria-selected={tab === "universities"} onClick={() => setTab("universities")}>
          Universities ({unis.length})
        </button>
        <button className="btn small" role="tab" aria-selected={tab === "scholarships"} onClick={() => setTab("scholarships")}>
          Scholarships
        </button>
        <input className="input" style={{ maxWidth: 260 }} placeholder="Filter" value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Filter" />
      </div>
      <ErrorText error={error} />

      {tab === "scholarships" ? (
        <ScholarshipsAdmin canEdit={canEdit || !!me.scholarshipEditor} />
      ) : tab === "universities" ? (
        <>
          {editU && <UniversityForm value={editU} onSave={(u) => save(() => backend.saveUniversity(u))} onCancel={() => setEditU(null)} />}
          <div className="row" style={{ margin: "12px 0" }}>
            {canEdit && (
              <button className="btn primary small" onClick={() => setEditU(blankUni())}>
                Add university
              </button>
            )}
            <button className="btn small" onClick={() => downloadText("universities.csv", universitiesToCsv(unis))}>
              Export CSV
            </button>
          </div>
          {canEdit && <Importer label="universities" parse={parseUniversitiesCsv} save={async (rows) => { for (const u of rows) await backend.saveUniversity(u); await load(); }} />}
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Country</th>
                  <th>Recognition</th>
                  <th>Approved</th>
                  <th>Welfare</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {unis.filter((u) => !f || `${u.name} ${u.city} ${u.country}`.toLowerCase().includes(f)).map((u) => (
                  <tr key={u.id}>
                    <td>
                      {u.name} {u.isDemo && <span className="pill warn">DEMO</span>}
                      <div className="small muted">{u.city}</div>
                    </td>
                    <td>{u.country}</td>
                    <td>
                      {u.recognitionStatus} {u.recognitionCheckedOn && <span className="small muted">({u.recognitionCheckedOn})</span>}
                    </td>
                    <td>{u.approvedPartner ? <span className="pill ok">Yes</span> : <span className="pill">No</span>}</td>
                    <td>{u.welfareRating ?? "—"}</td>
                    <td>
                      {canEdit && (
                        <button className="btn small" onClick={() => setEditU(u)}>
                          Edit
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <>
          {editP && <ProgrammeForm value={editP} universities={unis} onSave={(p) => save(() => backend.saveProgramme(p))} onCancel={() => setEditP(null)} />}
          <div className="row" style={{ margin: "12px 0" }}>
            {canEdit && unis.length > 0 && (
              <button className="btn primary small" onClick={() => setEditP(blankProg(unis[0].id))}>
                Add programme
              </button>
            )}
            <button className="btn small" onClick={() => downloadText("programmes.csv", programmesToCsv(progs))}>
              Export CSV
            </button>
          </div>
          {canEdit && <Importer label="programmes" parse={parseProgrammesCsv} save={async (rows) => { for (const p of rows) await backend.saveProgramme(p); await load(); }} />}
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Programme</th>
                  <th>Field · level</th>
                  <th>Tuition / year</th>
                  <th>Fee checked</th>
                  <th>Shown to students</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {progs.filter((p) => !f || `${p.name} ${p.field} ${uniById.get(p.universityId)?.name}`.toLowerCase().includes(f)).map((p) => {
                  const listed = isListable(p, uniById.get(p.universityId));
                  return (
                    <tr key={p.id}>
                      <td>
                        {p.name} {p.isDemo && <span className="pill warn">DEMO</span>}
                        <div className="small muted">{uniById.get(p.universityId)?.name}</div>
                      </td>
                      <td>
                        {p.field} · {p.level}
                      </td>
                      <td>
                        {p.currency} {fmtNum(p.tuitionPerYear)}
                        {!config.settings.rates.some((r) => r.currency === p.currency) && p.currency !== "TZS" && <div className="pill warn">No exchange rate</div>}
                      </td>
                      <td>{p.feeLastChecked ?? "—"}</td>
                      <td>{listed ? <span className="pill ok">Yes</span> : <span className="pill">No</span>}</td>
                      <td>
                        {canEdit && (
                          <button className="btn small" onClick={() => setEditP(p)}>
                            Edit
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  );
}
