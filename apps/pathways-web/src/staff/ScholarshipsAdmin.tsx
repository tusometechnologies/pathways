// Scholarships in the catalogue. Shown to students only when verified (with
// a source and a check date), active and before the deadline. Admin and DRI
// edit; counsellors can read.
import { COVERAGE, DESTINATIONS, STUDY_LEVELS } from "@tusome/pathways-core";
import { useEffect, useState } from "react";
import type { StaffScholarship } from "../backend/types.ts";
import { useApp } from "../state.tsx";
import { Check, ErrorText, Field, Loading } from "../ui/kit.tsx";

const blank = (): StaffScholarship => ({
  id: "", name: "", provider: "", country: "ANY", levels: [], fields: [], coverage: "partial", amountText: "", eligibilitySummary: "",
  deadline: null, applicationUrl: null, sourceUrl: null, lastChecked: null, verified: false, active: true,
});
const list = (s: string) => s.split(",").map((x) => x.trim()).filter(Boolean);

function Form({ value, onSave, onCancel }: { value: StaffScholarship; onSave: (s: StaffScholarship) => void; onCancel: () => void }) {
  const [s, setS] = useState(value);
  const set = (p: Partial<StaffScholarship>) => setS({ ...s, ...p });
  const ok = !s.verified || (!!s.sourceUrl && !!s.lastChecked);
  return (
    <div className="card">
      <h2>{s.id ? "Edit scholarship" : "New scholarship"}</h2>
      <div className="grid2">
        <Field label="Name">
          <input className="input" value={s.name} onChange={(e) => set({ name: e.target.value })} />
        </Field>
        <Field label="Provider">
          <input className="input" value={s.provider} onChange={(e) => set({ provider: e.target.value })} />
        </Field>
        <Field label="Country">
          <select className="input" value={s.country} onChange={(e) => set({ country: e.target.value as StaffScholarship["country"] })}>
            <option value="ANY">Any country</option>
            {DESTINATIONS.map((d) => (
              <option key={d}>{d}</option>
            ))}
          </select>
        </Field>
        <Field label="Coverage">
          <select className="input" value={s.coverage} onChange={(e) => set({ coverage: e.target.value as StaffScholarship["coverage"] })}>
            {COVERAGE.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </Field>
        <Field label="Levels (comma-separated; empty = any)" hint={STUDY_LEVELS.join(", ")}>
          <input className="input" value={s.levels.join(", ")} onChange={(e) => set({ levels: list(e.target.value).filter((x): x is StaffScholarship["levels"][number] => (STUDY_LEVELS as readonly string[]).includes(x)) })} />
        </Field>
        <Field label="Field codes (comma-separated; empty = any)">
          <input className="input" value={s.fields.join(", ")} onChange={(e) => set({ fields: list(e.target.value.toLowerCase()) })} />
        </Field>
        <Field label="Amount (as the provider states it)">
          <input className="input" value={s.amountText} onChange={(e) => set({ amountText: e.target.value })} />
        </Field>
        <Field label="Deadline (empty = rolling or not announced)">
          <input className="input" type="date" value={s.deadline ?? ""} onChange={(e) => set({ deadline: e.target.value || null })} />
        </Field>
        <Field label="Application page URL">
          <input className="input" type="url" value={s.applicationUrl ?? ""} onChange={(e) => set({ applicationUrl: e.target.value || null })} />
        </Field>
        <Field label="Source URL (provider's official page)">
          <input className="input" type="url" value={s.sourceUrl ?? ""} onChange={(e) => set({ sourceUrl: e.target.value || null })} />
        </Field>
        <Field label="Last checked">
          <input className="input" type="date" value={s.lastChecked ?? ""} onChange={(e) => set({ lastChecked: e.target.value || null })} />
        </Field>
      </div>
      <Field label="Who can apply (short summary)">
        <textarea className="input" style={{ minHeight: 70 }} value={s.eligibilitySummary} onChange={(e) => set({ eligibilitySummary: e.target.value })} />
      </Field>
      <Check checked={s.verified} onChange={(v) => set({ verified: v })}>
        Verified against the source (shown to students)
      </Check>
      {!ok && <p className="error">Verified scholarships need a source URL and a "last checked" date.</p>}
      <Check checked={s.active} onChange={(v) => set({ active: v })}>
        Active
      </Check>
      <div className="row">
        <button className="btn primary" disabled={!s.name || !ok} onClick={() => onSave(s)}>
          Save
        </button>
        <button className="btn" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </div>
  );
}

export default function ScholarshipsAdmin({ canEdit }: { canEdit: boolean }) {
  const { backend } = useApp();
  const [rows, setRows] = useState<StaffScholarship[] | null>(null);
  const [edit, setEdit] = useState<StaffScholarship | null>(null);
  const [error, setError] = useState<unknown>(null);
  const load = () => backend.scholarships().then(setRows).catch(setError);
  useEffect(() => {
    load();
  }, [backend]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!rows) return error ? <ErrorText error={error} /> : <Loading />;
  const today = new Date().toISOString().slice(0, 10);
  const daysAgo = (d: string | null) => (d ? Math.floor((Date.parse(today) - Date.parse(d)) / 86_400_000) : null);
  const shownToStudents = (s: StaffScholarship) =>
    s.verified && s.active && !!s.sourceUrl && !!s.lastChecked && (daysAgo(s.lastChecked) ?? 999) <= 62 && (!s.deadline || s.deadline >= today);
  const due = rows.filter((s) => s.verified && s.active && (!s.deadline || s.deadline >= today) && (daysAgo(s.lastChecked) ?? 999) > 30);
  return (
    <>
      {edit && <Form value={edit} onSave={(s) => backend.saveScholarship(s).then(() => { setEdit(null); load(); }).catch(setError)} onCancel={() => setEdit(null)} />}
      <p className="small muted">
        Owners: Joseph and Hamis (re-check monthly). Re-check each scholarship against the provider's page and update "Last checked". After 30 days a reminder
        appears; after 62 days the scholarship is hidden from students until it is re-checked.
      </p>
      {due.length > 0 && (
        <p className="notice warn">
          Due for re-check: {due.map((s) => s.name).join(", ")}
        </p>
      )}
      <ErrorText error={error} />
      {canEdit && (
        <button className="btn primary small" style={{ margin: "12px 0" }} onClick={() => setEdit(blank())}>
          Add scholarship
        </button>
      )}
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Scholarship</th>
              <th>Country · coverage</th>
              <th>Deadline</th>
              <th>Checked</th>
              <th>Shown to students</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.map((s) => (
              <tr key={s.id}>
                <td>
                  {s.name} {s.isDemo && <span className="pill warn">DEMO</span>}
                  <div className="small muted">{s.provider}</div>
                </td>
                <td>
                  {s.country} · {s.coverage}
                </td>
                <td>{s.deadline ?? "Rolling"}{s.deadline && s.deadline < today && <div className="pill">Closed</div>}</td>
                <td>
                  {s.lastChecked ?? "—"}
                  {(daysAgo(s.lastChecked) ?? 0) > 30 && s.verified && <div className="pill warn">Re-check due</div>}
                </td>
                <td>{shownToStudents(s) ? <span className="pill ok">Yes</span> : <span className="pill">No</span>}</td>
                <td>
                  {canEdit && (
                    <button className="btn small" onClick={() => setEdit(s)}>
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
  );
}
