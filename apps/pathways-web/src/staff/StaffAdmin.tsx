// Admin: invite staff, change roles, deactivate and reactivate. The
// database keeps at least one active Admin and removes access at once when
// someone is deactivated. Deactivate rather than delete, so records of who
// did what stay intact.
import { useEffect, useState } from "react";
import type { StaffMember, StaffRole } from "../backend/types.ts";
import { fmtDate } from "../i18n/index.tsx";
import { useApp } from "../state.tsx";
import { ErrorText, Field, Loading, Notice } from "../ui/kit.tsx";
import { useStaff } from "./StaffApp.tsx";

export const ROLE_INFO: Record<StaffRole, { label: string; can: string }> = {
  admin: { label: "Admin", can: "Everything, including managing staff and recording refunds." },
  dri: { label: "DRI", can: "All requests and files, catalogue, settings, content, payments (view) and analytics. Cannot manage staff or record refunds." },
  counsellor: { label: "Counsellor", can: "Only files assigned to them: notes, messages, stages, follow-ups, consultation times. Catalogue read-only." },
  finance: { label: "Finance", can: "Payments, refunds and revenue only. No student details or documents." },
};
const ROLES = Object.keys(ROLE_INFO) as StaffRole[];

export default function StaffAdmin() {
  const { backend } = useApp();
  const { me } = useStaff();
  const [list, setList] = useState<StaffMember[] | null>(null);
  const [form, setForm] = useState({ email: "", fullName: "", role: "counsellor" as StaffRole, phone: "" });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [showInactive, setShowInactive] = useState(false);

  const load = () => backend.staffOverview().then(setList).catch(setError);
  useEffect(() => {
    load();
  }, [backend]); // eslint-disable-line react-hooks/exhaustive-deps

  const run = async (fn: () => Promise<void>, done: string) => {
    setBusy(true);
    setError(null);
    setMsg(null);
    try {
      await fn();
      setMsg(done);
      await load();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };

  const invite = (e: React.FormEvent) => {
    e.preventDefault();
    run(async () => {
      await backend.inviteStaff({ email: form.email, fullName: form.fullName, role: form.role, phone: form.phone || null });
      setForm({ email: "", fullName: "", role: "counsellor", phone: "" });
    }, `Invitation sent to ${form.email}. They set a password from the email, then set up an authenticator app at first sign-in.`);
  };

  const changeRole = (s: StaffMember, role: StaffRole) => {
    if (role === s.role) return;
    if (!confirm(`Change ${s.name} from ${ROLE_INFO[s.role].label} to ${ROLE_INFO[role].label}?\n\n${ROLE_INFO[role].label}: ${ROLE_INFO[role].can}`)) return load();
    run(() => backend.updateStaff(s.id, { role }), `${s.name} is now ${ROLE_INFO[role].label}.`);
  };

  const setActive = (s: StaffMember, active: boolean) => {
    const warn = !active && s.openFiles > 0 ? `\n\n${s.name} has ${s.openFiles} open file(s). Reassign them in Requests afterwards.` : "";
    if (!confirm(`${active ? "Reactivate" : "Deactivate"} ${s.name}?${active ? "" : " They lose access immediately."}${warn}`)) return;
    run(() => backend.updateStaff(s.id, { active }), `${s.name} ${active ? "reactivated" : "deactivated"}.`);
  };

  if (!list) return error ? <ErrorText error={error} /> : <Loading />;
  const shown = list.filter((s) => showInactive || s.active);
  const inactive = list.filter((s) => !s.active).length;
  const unassignedFromInactive = list.filter((s) => !s.active && s.openFiles > 0);

  return (
    <>
      <h1>Staff</h1>
      <p className="muted small">
        Everyone signs in with a password and an authenticator app. Deactivate people who leave rather than deleting them, so the record of who did what is kept.
      </p>

      <form className="card" onSubmit={invite}>
        <h2>Invite a staff member</h2>
        <div className="grid2">
          <Field label="Work email">
            <input className="input" type="email" inputMode="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </Field>
          <Field label="Full name">
            <input className="input" required value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} />
          </Field>
          <Field label="Role" hint={ROLE_INFO[form.role].can}>
            <select className="input" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as StaffRole })}>
              {ROLES.map((r) => (
                <option key={r} value={r}>
                  {ROLE_INFO[r].label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Phone (optional, for click-to-call)">
            <input className="input" type="tel" inputMode="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          </Field>
        </div>
        <button className="btn primary" disabled={busy}>
          Send invitation
        </button>
        {backend.mode === "demo" && <p className="small muted">DEMO: no email is sent. The new person can sign in with their email, any password and code 123456.</p>}
      </form>

      {msg && <Notice kind="ok">{msg}</Notice>}
      <ErrorText error={error} />
      {unassignedFromInactive.length > 0 && (
        <Notice kind="warn">
          Inactive staff still hold open files: {unassignedFromInactive.map((s) => `${s.name} (${s.openFiles})`).join(", ")}. Reassign them in{" "}
          <a href="#/staff/inbox">Requests</a>.
        </Notice>
      )}

      <div className="spread" style={{ margin: "16px 0 8px" }}>
        <h2>Team ({list.filter((s) => s.active).length} active)</h2>
        {inactive > 0 && (
          <label className="check">
            <input type="checkbox" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} /> Show inactive ({inactive})
          </label>
        )}
      </div>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Name</th>
              <th>Role</th>
              <th>Last sign-in</th>
              <th>2-factor</th>
              <th>Open files</th>
              <th>Scholarships</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {shown.map((s) => {
              const self = s.id === me.id;
              return (
                <tr key={s.id} style={s.active ? undefined : { opacity: 0.6 }}>
                  <td>
                    {s.name} {self && <span className="pill">You</span>} {!s.active && <span className="pill">Inactive</span>}
                    <div className="small muted">
                      {s.email}
                      {s.phone && ` · ${s.phone}`}
                    </div>
                  </td>
                  <td>
                    <select className="input" style={{ minWidth: 140 }} value={s.role} disabled={busy || !s.active || self} onChange={(e) => changeRole(s, e.target.value as StaffRole)} aria-label={`Role of ${s.name}`}>
                      {ROLES.map((r) => (
                        <option key={r} value={r}>
                          {ROLE_INFO[r].label}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td>{s.lastSignInAt ? fmtDate(s.lastSignInAt, "en") : <span className="pill warn">Invitation not accepted</span>}</td>
                  <td>{s.mfaEnrolled ? <span className="pill ok">Set up</span> : <span className="pill warn">Not yet</span>}</td>
                  <td>{s.openFiles}</td>
                  <td>
                    <label className="check" style={{ padding: 0 }}>
                      <input
                        type="checkbox"
                        checked={s.role === "admin" || s.role === "dri" || !!s.scholarshipEditor}
                        disabled={busy || !s.active || s.role === "admin" || s.role === "dri"}
                        onChange={(e) => run(() => backend.updateStaff(s.id, { scholarshipEditor: e.target.checked }), `${s.name} ${e.target.checked ? "can now" : "can no longer"} edit scholarships.`)}
                        aria-label={`${s.name} can edit scholarships`}
                      />
                      <span className="small">Can edit</span>
                    </label>
                  </td>
                  <td>
                    <div className="row">
                      {!s.lastSignInAt && s.active && (
                        <button className="btn small" disabled={busy} onClick={() => run(() => backend.resendInvite(s.id), `Invitation sent again to ${s.email}.`)}>
                          Resend invite
                        </button>
                      )}
                      {!self &&
                        (s.active ? (
                          <button className="btn small danger" disabled={busy} onClick={() => setActive(s, false)}>
                            Deactivate
                          </button>
                        ) : (
                          <button className="btn small" disabled={busy} onClick={() => setActive(s, true)}>
                            Reactivate
                          </button>
                        ))}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="small muted">You cannot change your own role or deactivate yourself; ask another Admin. There must always be at least one active Admin.</p>

      <section className="card" style={{ marginTop: 16 }}>
        <h2>What each role can do</h2>
        <dl className="kv">
          {ROLES.map((r) => (
            <div key={r} style={{ display: "contents" }}>
              <dt>{ROLE_INFO[r].label}</dt>
              <dd>{ROLE_INFO[r].can}</dd>
            </div>
          ))}
        </dl>
      </section>
    </>
  );
}
