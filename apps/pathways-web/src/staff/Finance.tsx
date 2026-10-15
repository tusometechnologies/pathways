// Payments for Finance/Admin/DRI: file number and payment data only, never
// student names or documents. Reconciliation export for the accounts.
import { toCsv } from "@tusome/pathways-core";
import { useEffect, useState } from "react";
import type { FinancePayment } from "../backend/types.ts";
import { downloadText } from "../lib/download.ts";
import { fmtNum } from "../i18n/index.tsx";
import { useApp } from "../state.tsx";
import { ErrorText, Loading } from "../ui/kit.tsx";
import { useStaff } from "./StaffApp.tsx";

export default function Finance() {
  const { backend } = useApp();
  const { me } = useStaff();
  const [rows, setRows] = useState<FinancePayment[] | null>(null);
  const [status, setStatus] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [error, setError] = useState<unknown>(null);
  const load = () => backend.financePayments().then(setRows).catch(setError);
  useEffect(() => {
    load();
  }, [backend]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!rows) return error ? <ErrorText error={error} /> : <Loading />;
  const shown = rows.filter((r) => (!status || r.status === status) && (!from || r.createdAt.slice(0, 10) >= from) && (!to || r.createdAt.slice(0, 10) <= to));
  const total = (s: string) => shown.filter((r) => r.status === s).reduce((t, r) => t + r.amount, 0);

  const exportCsv = () =>
    downloadText(
      `pathways-payments-${new Date().toISOString().slice(0, 10)}.csv`,
      toCsv(
        ["Date", "Time (UTC)", "Receipt number", "File number", "Request ref", "Amount (TZS)", "Method", "Provider", "Provider reference", "Status"],
        shown.map((r) => [r.createdAt.slice(0, 10), r.createdAt.slice(11, 19), r.receiptNumber, r.fileNumber, r.ref, r.amount, r.method, r.provider, r.providerRef, r.status]),
      ),
    );

  return (
    <>
      <h1>Payments</h1>
      <div className="stats">
        <div className="card stat">
          <span className="muted small">Received</span>
          <b>TZS {fmtNum(total("success"))}</b>
        </div>
        <div className="card stat">
          <span className="muted small">Pending</span>
          <b>TZS {fmtNum(total("pending"))}</b>
        </div>
        <div className="card stat">
          <span className="muted small">Refunded</span>
          <b>TZS {fmtNum(total("refunded"))}</b>
        </div>
      </div>
      <div className="filters">
        <select className="input" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status">
          <option value="">All statuses</option>
          {["success", "pending", "failed", "refunded"].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <input className="input" type="date" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="From" />
        <input className="input" type="date" value={to} onChange={(e) => setTo(e.target.value)} aria-label="To" />
        <button className="btn" onClick={exportCsv}>
          Export for reconciliation (CSV)
        </button>
      </div>
      <p className="small muted">The portal receipt is a payment acknowledgement. Fiscal receipts (TRA EFD/VFD) are issued separately [VERIFY with TUSOME accountant].</p>
      <ErrorText error={error} />
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Date</th>
              <th>Receipt</th>
              <th>File</th>
              <th>Amount</th>
              <th>Method</th>
              <th>Provider ref.</th>
              <th>Status</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => (
              <tr key={r.id}>
                <td>{new Date(r.createdAt).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}</td>
                <td>{r.receiptNumber ?? "—"}</td>
                <td>{r.fileNumber ?? r.ref}</td>
                <td>TZS {fmtNum(r.amount)}</td>
                <td>{r.method}</td>
                <td>{r.providerRef ?? "—"}</td>
                <td>
                  <span className={`pill ${r.status === "success" ? "ok" : r.status === "pending" ? "warn" : "bad"}`}>{r.status}</span>
                </td>
                <td>
                  {r.status === "success" && (me.role === "admin" || me.role === "finance") && (
                    <button
                      className="btn small"
                      onClick={() => {
                        const note = prompt("Refund note (provider reference and reason):");
                        if (note) backend.recordRefund(r.id, note).then(load).catch(setError);
                      }}
                    >
                      Record refund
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
