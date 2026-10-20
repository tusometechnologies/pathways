// Callback requests from the public help button. Anyone on the counselling
// team can take one; whoever first changes its status is recorded.
import { whatsappLink } from "@tusome/pathways-core";
import { useEffect, useState } from "react";
import type { CallbackRequest } from "../backend/types.ts";
import { useApp } from "../state.tsx";
import { ErrorText, Loading } from "../ui/kit.tsx";
import { useStaff } from "./StaffApp.tsx";

const when = (iso: string) => new Date(iso).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" });

export default function Callbacks() {
  const { backend } = useApp();
  const { staff } = useStaff();
  const [list, setList] = useState<CallbackRequest[] | null>(null);
  const [filter, setFilter] = useState<"open" | "all">("open");
  const [error, setError] = useState<unknown>(null);
  const load = () => backend.callbacks().then(setList).catch(setError);
  useEffect(() => {
    load();
  }, [backend]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!list) return error ? <ErrorText error={error} /> : <Loading />;
  const shown = list.filter((c) => filter === "all" || c.status !== "closed");
  const name = (id: string | null) => (id ? staff.find((s) => s.id === id)?.name ?? "Staff" : "—");
  const update = (id: string, p: Parameters<typeof backend.updateCallback>[1]) => backend.updateCallback(id, p).then(load).catch(setError);

  return (
    <>
      <div className="spread">
        <h1>Callback requests</h1>
        <select className="input" style={{ maxWidth: 200 }} value={filter} onChange={(e) => setFilter(e.target.value as "open" | "all")} aria-label="Show">
          <option value="open">New and contacted</option>
          <option value="all">All, including closed</option>
        </select>
      </div>
      <p className="small muted">From the "Need help?" button on public pages. The person consented to be called or messaged on this number. Start a request for them only if they agree.</p>
      <ErrorText error={error} />
      {shown.length === 0 && <p className="muted">No callback requests.</p>}
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Received</th>
              <th>Who</th>
              <th>Best time · topic</th>
              <th>Status</th>
              <th>Note</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((c) => {
              const wa = whatsappLink(c.phone, c.lang === "sw" ? `Habari ${c.name}, ni TUSOME. Uliomba tukupigie.` : `Hello ${c.name}, this is TUSOME. You asked us to call you back.`);
              return (
                <tr key={c.id}>
                  <td>{when(c.createdAt)}</td>
                  <td>
                    <strong>{c.name}</strong> <span className="pill">{c.lang.toUpperCase()}</span>
                    <div className="row" style={{ marginTop: 4 }}>
                      <a className="btn small" href={`tel:${c.phone}`}>
                        Call {c.phone}
                      </a>
                      {wa && (
                        <a className="btn small" href={wa} target="_blank" rel="noopener noreferrer">
                          WhatsApp
                        </a>
                      )}
                    </div>
                  </td>
                  <td className="small">
                    {c.preferredTime || "—"}
                    {c.topic && <div>{c.topic}</div>}
                  </td>
                  <td>
                    <select className="input" style={{ minWidth: 130 }} value={c.status} onChange={(e) => update(c.id, { status: e.target.value as CallbackRequest["status"] })} aria-label={`Status for ${c.name}`}>
                      <option value="new">New</option>
                      <option value="contacted">Contacted</option>
                      <option value="closed">Closed</option>
                    </select>
                    <div className="small muted">{name(c.handledBy)}</div>
                  </td>
                  <td>
                    <textarea className="input" style={{ minHeight: 60, minWidth: 180 }} defaultValue={c.staffNote} onBlur={(e) => e.target.value !== c.staffNote && update(c.id, { staffNote: e.target.value })} aria-label={`Note for ${c.name}`} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
