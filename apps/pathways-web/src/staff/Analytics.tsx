// Analytics (Section 7). Rows are anonymised before they reach the browser:
// student IDs, dates and categories only.
import {
  FUNNEL_STEPS,
  DESTINATIONS,
  affordabilityGap,
  applyFilters,
  demandBy,
  funnel,
  funnelByMonth,
  funnelCsv,
  matchQuality,
  registerCsv,
  revenue,
  unmetDemand,
  type AnalyticsRow,
  type DemandKey,
  type Destination,
} from "@tusome/pathways-core";
import { useEffect, useState } from "react";
import { downloadText } from "../lib/download.ts";
import { fmtNum } from "../i18n/index.tsx";
import { useApp } from "../state.tsx";
import { ErrorText, Loading } from "../ui/kit.tsx";
import { stageLabel } from "./Inbox.tsx";
import { useStaff } from "./StaffApp.tsx";

const pct = (x: number | null) => (x === null ? "—" : `${Math.round(x * 100)}%`);

function Bars({ data, total }: { data: { value: string; count: number }[]; total?: number }) {
  const max = Math.max(1, ...data.map((d) => d.count));
  return (
    <table>
      <tbody>
        {data.slice(0, 12).map((d) => (
          <tr key={d.value}>
            <td style={{ width: "35%" }}>{d.value}</td>
            <td>
              <div className="bar" style={{ width: `${(d.count / max) * 100}%` }} aria-hidden />
            </td>
            <td style={{ width: 70, textAlign: "right" }}>
              {d.count}
              {total ? <span className="small muted"> ({pct(d.count / total)})</span> : null}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export default function Analytics() {
  const { backend } = useApp();
  const { me, staff } = useStaff();
  const [rows, setRows] = useState<AnalyticsRow[] | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [counsellor, setCounsellor] = useState("");
  const [dest, setDest] = useState("");
  const [demandKey, setDemandKey] = useState<DemandKey>("profession");

  useEffect(() => {
    backend.analyticsRows().then(setRows).catch(setError);
  }, [backend]);
  if (!rows) return error ? <ErrorText error={error} /> : <Loading />;

  const data = applyFilters(rows, { from: from || undefined, to: to || undefined, counsellorId: counsellor || undefined, destination: (dest || undefined) as Destination | undefined });
  const financeOnly = me.role === "finance";
  const rev = revenue(data);
  const f = funnel(data);
  const mq = matchQuality(data);
  const stamp = new Date().toISOString().slice(0, 10);

  return (
    <>
      <h1>Analytics</h1>
      <p className="small muted">Anonymised: student IDs only. {me.role === "counsellor" && "Showing your assigned students."}</p>
      <div className="filters">
        <input className="input" type="date" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="From" />
        <input className="input" type="date" value={to} onChange={(e) => setTo(e.target.value)} aria-label="To" />
        {me.role !== "counsellor" && (
          <select className="input" value={counsellor} onChange={(e) => setCounsellor(e.target.value)} aria-label="Counsellor">
            <option value="">All counsellors</option>
            {staff.filter((s) => s.role === "counsellor").map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        )}
        <select className="input" value={dest} onChange={(e) => setDest(e.target.value)} aria-label="Destination">
          <option value="">All destinations</option>
          {DESTINATIONS.map((d) => (
            <option key={d}>{d}</option>
          ))}
        </select>
      </div>

      {(me.role === "admin" || me.role === "finance" || me.role === "dri") && (
        <section className="card">
          <h2>Revenue (file-opening fees)</h2>
          <div className="stats">
            <div className="stat">
              <span className="muted small">Received ({rev.receivedCount})</span>
              <b>TZS {fmtNum(rev.received)}</b>
            </div>
            <div className="stat">
              <span className="muted small">Pending ({rev.pendingCount})</span>
              <b>TZS {fmtNum(rev.pending)}</b>
            </div>
            <div className="stat">
              <span className="muted small">Refunded ({rev.refundedCount})</span>
              <b>TZS {fmtNum(rev.refunded)}</b>
            </div>
          </div>
        </section>
      )}

      {!financeOnly && (
        <>
          <section className="card">
            <div className="spread">
              <h2>Funnel ({data.length} started)</h2>
              <button className="btn small" onClick={() => downloadText(`pathways-funnel-${stamp}.csv`, funnelCsv(data))}>
                Export by month
              </button>
            </div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Step</th>
                    <th>Count</th>
                    <th>From previous</th>
                    <th>From start</th>
                  </tr>
                </thead>
                <tbody>
                  {f.map((l) => (
                    <tr key={l.step}>
                      <td>{stageLabel(l.step)}</td>
                      <td>{l.count}</td>
                      <td>{pct(l.fromPrevious)}</td>
                      <td>
                        <div className="bar" style={{ width: `${Math.max(2, l.fromStart * 100)}%` }} aria-hidden /> {pct(l.fromStart)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <details>
              <summary>By month</summary>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Month</th>
                      {FUNNEL_STEPS.map((s) => (
                        <th key={s}>{stageLabel(s)}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {funnelByMonth(data).map((m) => (
                      <tr key={m.month}>
                        <td>{m.month}</td>
                        {m.lines.map((l) => (
                          <td key={l.step}>{l.count}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          </section>

          <section className="card">
            <div className="spread">
              <h2>Demand</h2>
              <select className="input" style={{ maxWidth: 200 }} value={demandKey} onChange={(e) => setDemandKey(e.target.value as DemandKey)} aria-label="Group by">
                {(["profession", "field", "level", "destination", "budgetBandId", "region", "leadSource"] as DemandKey[]).map((k) => (
                  <option key={k} value={k}>
                    {k === "budgetBandId" ? "budget band" : k === "leadSource" ? "lead source" : k}
                  </option>
                ))}
              </select>
            </div>
            <Bars data={demandBy(data, demandKey)} total={data.length} />
            <h3>Unmet demand (no verified programme)</h3>
            {unmetDemand(data).length ? <Bars data={unmetDemand(data)} /> : <p className="muted">None in this period.</p>}
          </section>

          <section className="card">
            <h2>Affordability gap</h2>
            <p className="small muted">Share of students whose budget band is below the cheapest matching programme.</p>
            <div className="grid2">
              {(["field", "destination"] as const).map((by) => (
                <div key={by}>
                  <h3>By {by}</h3>
                  <table>
                    <tbody>
                      {affordabilityGap(data, by).map((g) => (
                        <tr key={g.value}>
                          <td>{g.value}</td>
                          <td>
                            {g.gap}/{g.total}
                          </td>
                          <td>{pct(g.share)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ))}
            </div>
          </section>

          <section className="card">
            <h2>Match quality</h2>
            <div className="stats">
              {[["Chose option 1", mq.option1], ["Option 2", mq.option2], ["Option 3", mq.option3], ["Tanzania option", mq.tanzania], ["Counsellor overrides", mq.overrides]].map(([l, n]) => (
                <div className="stat" key={l as string}>
                  <span className="muted small">{l}</span>
                  <b>{n}</b>
                  {typeof n === "number" && l !== "Counsellor overrides" && <span className="small muted">{pct(mq.chose ? n / mq.chose : null)}</span>}
                </div>
              ))}
            </div>
          </section>

          <section className="card">
            <h2>Lead & Student Register</h2>
            <p className="small muted">Columns: Student ID, date of enquiry, source of lead, region, programme interest, pathway assessment date, shortlisted universities, application date, offers, accepted university, visa status, consent on file. No names or passport numbers.</p>
            <button className="btn" onClick={() => downloadText(`lead-student-register-${stamp}.csv`, registerCsv(data))}>
              Export register (CSV)
            </button>
          </section>
        </>
      )}
    </>
  );
}
