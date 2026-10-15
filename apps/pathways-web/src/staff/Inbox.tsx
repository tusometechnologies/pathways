import { useEffect, useMemo, useState } from "react";
import { STAGES } from "@tusome/pathways-core";
import type { Alert, InboxRow } from "../backend/types.ts";
import { fmtDate } from "../i18n/index.tsx";
import { navigate } from "../lib/router.ts";
import { useApp } from "../state.tsx";
import { ErrorText, Loading } from "../ui/kit.tsx";
import { useStaff } from "./StaffApp.tsx";

export const stageLabel = (s: string) => s.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());

const FLAG_LABELS: Record<keyof InboxRow["flags"], [string, string]> = {
  minor: ["Under 18", "bad"],
  regulated: ["Regulated profession", "warn"],
  noMatch: ["No match", "bad"],
  budgetGap: ["Budget gap", "warn"],
  paymentPending: ["Payment pending", "warn"],
};

export const Flags = ({ flags }: { flags: InboxRow["flags"] }) => (
  <>
    {(Object.keys(flags) as (keyof InboxRow["flags"])[])
      .filter((k) => flags[k])
      .map((k) => (
        <span key={k} className={`pill ${FLAG_LABELS[k][1]}`}>
          {FLAG_LABELS[k][0]}
        </span>
      ))}
  </>
);

function Alerts({ list, onResolve }: { list: Alert[]; onResolve: (id: string) => void }) {
  const open = list.filter((a) => !a.resolvedAt);
  if (!open.length) return <p className="muted">No open alerts.</p>;
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>When</th>
            <th>Alert</th>
            <th>File</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {open.map((a) => (
            <tr key={a.id}>
              <td>{fmtDate(a.createdAt, "en")}</td>
              <td>
                <span className={`pill ${a.kind === "welfare_keyword" || a.kind === "under_18" ? "bad" : "warn"}`}>{stageLabel(a.kind)}</span> {a.message}
              </td>
              <td>{a.requestId && <a href={`#/staff/file/${a.requestId}`}>Open</a>}</td>
              <td>
                <button className="btn small" onClick={() => onResolve(a.id)}>
                  Resolve
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Inbox({ alertsOnly = false }: { alertsOnly?: boolean }) {
  const { backend } = useApp();
  const { me, staff } = useStaff();
  const [rows, setRows] = useState<InboxRow[] | null>(null);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [error, setError] = useState<unknown>(null);
  const [q, setQ] = useState("");
  const [stage, setStage] = useState("");
  const [flag, setFlag] = useState("");
  const [mine, setMine] = useState(false);

  const load = () => {
    backend.inbox().then(setRows).catch(setError);
    backend.alerts().then(setAlerts).catch(() => undefined);
  };
  useEffect(load, [backend]);

  const counsellors = staff.filter((s) => s.role === "counsellor");
  const name = (id: string | null) => staff.find((s) => s.id === id)?.name ?? "—";
  const filtered = useMemo(
    () =>
      (rows ?? []).filter(
        (r) =>
          (!q || `${r.ref} ${r.fileNumber ?? ""} ${r.professionText} ${r.contactPhone ?? ""} ${r.contactEmail ?? ""}`.toLowerCase().includes(q.toLowerCase())) &&
          (!stage || r.stage === stage) &&
          (!flag || r.flags[flag as keyof InboxRow["flags"]]) &&
          (!mine || r.assignedCounsellor === me.id),
      ),
    [rows, q, stage, flag, mine, me.id],
  );

  if (error) return <ErrorText error={error} />;
  if (!rows) return <Loading />;

  if (alertsOnly)
    return (
      <>
        <h1>Alerts</h1>
        <Alerts list={alerts} onResolve={(id) => backend.resolveAlert(id).then(load)} />
      </>
    );

  return (
    <>
      <div className="spread">
        <h1>Requests</h1>
        <span className="muted small">
          {filtered.length} of {rows.length}
          {me.role === "counsellor" && " (assigned to you)"}
        </span>
      </div>
      {alerts.filter((a) => !a.resolvedAt).length > 0 && (
        <p>
          <a className="pill bad" href="#/staff/alerts">
            {alerts.filter((a) => !a.resolvedAt).length} open alerts
          </a>
        </p>
      )}
      <div className="filters">
        <input className="input" placeholder="Search ref, file no., profession, phone" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search" />
        <select className="input" value={stage} onChange={(e) => setStage(e.target.value)} aria-label="Stage">
          <option value="">All stages</option>
          {STAGES.map((s) => (
            <option key={s} value={s}>
              {stageLabel(s)}
            </option>
          ))}
        </select>
        <select className="input" value={flag} onChange={(e) => setFlag(e.target.value)} aria-label="Flag">
          <option value="">Any flag</option>
          {Object.entries(FLAG_LABELS).map(([k, [l]]) => (
            <option key={k} value={k}>
              {l}
            </option>
          ))}
        </select>
        {me.role !== "counsellor" && (
          <label className="check">
            <input type="checkbox" checked={mine} onChange={(e) => setMine(e.target.checked)} /> Mine
          </label>
        )}
      </div>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Ref / file</th>
              <th>Received</th>
              <th>Profession</th>
              <th>Level · budget · destinations</th>
              <th>Top matches</th>
              <th>Complete</th>
              <th>Flags</th>
              <th>Stage</th>
              <th>Counsellor</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((r) => (
              <tr key={r.id} className="click" onClick={() => navigate(`/staff/file/${r.id}`)}>
                <td>
                  <a href={`#/staff/file/${r.id}`} onClick={(e) => e.stopPropagation()}>
                    {r.fileNumber ?? r.ref}
                  </a>
                  {r.isDemo && <span className="pill warn">DEMO</span>}
                </td>
                <td>{fmtDate(r.createdAt, "en")}</td>
                <td>{r.professionText || "—"}</td>
                <td className="small">
                  {r.level || "—"} · {r.budgetBandId || "—"} · {[...r.destinations, ...(r.openToAdvice ? ["open"] : [])].join(", ") || "—"}
                </td>
                <td className="small">{r.topMatches.join("; ") || "—"}</td>
                <td>{r.completeness}%</td>
                <td>
                  <Flags flags={r.flags} />
                </td>
                <td>{stageLabel(r.stage)}</td>
                <td onClick={(e) => e.stopPropagation()}>
                  {me.role === "admin" || me.role === "dri" ? (
                    <select
                      className="input"
                      style={{ minWidth: 150 }}
                      value={r.assignedCounsellor ?? ""}
                      onChange={(e) => backend.assignCounsellor(r.id, e.target.value || null).then(load)}
                      aria-label="Assign counsellor"
                    >
                      <option value="">Unassigned</option>
                      {counsellors.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  ) : (
                    name(r.assignedCounsellor)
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
