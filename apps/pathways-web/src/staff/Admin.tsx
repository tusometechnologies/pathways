// Admin/DRI pages: profession mapping, matching settings, editable content
// and consultation times (counsellors manage their own times).
import { DEFAULT_SETTINGS, validateSettings, type BudgetBand, type ExchangeRate, type MatchSettings, type Profession } from "@tusome/pathways-core";
import { useEffect, useState } from "react";
import type { IntroBooking, Slot } from "../backend/types.ts";
import { en } from "../i18n/en.ts";
import { fmtNum } from "../i18n/index.tsx";
import { useApp } from "../state.tsx";
import { Check, ErrorText, Field, Loading, Notice } from "../ui/kit.tsx";
import { useStaff } from "./StaffApp.tsx";

function Professions() {
  const { backend, config, reloadConfig } = useApp();
  const [edit, setEdit] = useState<Profession | null>(null);
  const [error, setError] = useState<unknown>(null);
  const list = (s: string) => s.split(",").map((x) => x.trim()).filter(Boolean);
  const save = async () => {
    if (!edit) return;
    try {
      await backend.saveProfession({ ...edit, id: edit.id || edit.nameEn.toLowerCase().replace(/[^a-z0-9]+/g, "_") });
      await reloadConfig();
      setEdit(null);
    } catch (e) {
      setError(e);
    }
  };
  return (
    <>
      <h1>Profession mapping</h1>
      <p className="muted small">Profession → fields of study. A programme matches when its field code is in the list. Regulated professions show the registration notice (edit its text under Content, key "regulated_notice").</p>
      <button className="btn primary small" onClick={() => setEdit({ id: "", nameEn: "", nameSw: "", aliases: [], fields: [], regulated: false })}>
        Add profession
      </button>
      {edit && (
        <div className="card">
          <div className="grid2">
            <Field label="Name (English)">
              <input className="input" value={edit.nameEn} onChange={(e) => setEdit({ ...edit, nameEn: e.target.value })} />
            </Field>
            <Field label="Name (Kiswahili)">
              <input className="input" value={edit.nameSw} onChange={(e) => setEdit({ ...edit, nameSw: e.target.value })} />
            </Field>
            <Field label="Other names students may type (comma-separated)">
              <input className="input" value={edit.aliases.join(", ")} onChange={(e) => setEdit({ ...edit, aliases: list(e.target.value) })} />
            </Field>
            <Field label="Field of study codes (comma-separated)">
              <input className="input" value={edit.fields.join(", ")} onChange={(e) => setEdit({ ...edit, fields: list(e.target.value.toLowerCase()) })} />
            </Field>
          </div>
          <Check checked={edit.regulated} onChange={(v) => setEdit({ ...edit, regulated: v })}>
            Regulated in Tanzania (registration needed after graduation) [VERIFY per profession]
          </Check>
          <div className="row">
            <button className="btn primary" onClick={save} disabled={!edit.nameEn || !edit.nameSw}>
              Save
            </button>
            <button className="btn" onClick={() => setEdit(null)}>
              Cancel
            </button>
          </div>
        </div>
      )}
      <ErrorText error={error} />
      <div className="table-wrap" style={{ marginTop: 12 }}>
        <table>
          <thead>
            <tr>
              <th>Profession</th>
              <th>Kiswahili</th>
              <th>Fields</th>
              <th>Regulated</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {config.professions.map((p) => (
              <tr key={p.id}>
                <td>
                  {p.nameEn}
                  <div className="small muted">{p.aliases.join(", ")}</div>
                </td>
                <td>{p.nameSw}</td>
                <td>{p.fields.join(", ")}</td>
                <td>{p.regulated ? "Yes" : "No"}</td>
                <td>
                  <button className="btn small" onClick={() => setEdit(p)}>
                    Edit
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

function Settings() {
  const { backend, config, reloadConfig } = useApp();
  const [s, setS] = useState<MatchSettings>(config.settings);
  const [fee, setFee] = useState<{ amount: number; currency: string; validity_months: number | null } | null>(null);
  const [other, setOther] = useState<{ uploads: { max_mb: number }; retention: { abandoned_months: number }; channels: Record<string, boolean>; welfare: string[] } | null>(null);
  const [free, setFree] = useState<{ enabled: boolean; minutes: number }>({ enabled: true, minutes: 30 });
  const [payMode, setPayMode] = useState<"manual" | "provider">(config.paymentsMode);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);

  useEffect(() => {
    backend.getSettings("free_consultation").then((v) => v && setFree(v as { enabled: boolean; minutes: number })).catch(() => undefined);
    Promise.all([backend.getSettings("fee"), backend.getSettings("uploads"), backend.getSettings("retention"), backend.getSettings("channels"), backend.getSettings("welfare_keywords")])
      .then(([f, u, r, c, w]) => {
        setFee((f as typeof fee) ?? { amount: 50000, currency: "TZS", validity_months: null });
        setOther({ uploads: (u as { max_mb: number }) ?? { max_mb: 5 }, retention: (r as { abandoned_months: number }) ?? { abandoned_months: 12 }, channels: (c as Record<string, boolean>) ?? {}, welfare: (w as string[]) ?? [] });
      })
      .catch(setError);
  }, [backend]);

  const errors = validateSettings(s);
  const setW = (k: keyof MatchSettings["weights"], v: number) => setS({ ...s, weights: { ...s.weights, [k]: v } });
  const setBand = (i: number, b: Partial<BudgetBand>) => setS({ ...s, budgetBands: s.budgetBands.map((x, j) => (j === i ? { ...x, ...b } : x)) });
  const setRate = (i: number, r: Partial<ExchangeRate>) => setS({ ...s, rates: s.rates.map((x, j) => (j === i ? { ...x, ...r } : x)) });

  const save = async () => {
    setMsg(null);
    try {
      await backend.saveSettings("matching", s);
      if (fee) await backend.saveSettings("fee", fee);
      await backend.saveSettings("free_consultation", free);
      await backend.saveSettings("payments", { mode: payMode });
      if (other) {
        await backend.saveSettings("uploads", other.uploads);
        await backend.saveSettings("retention", other.retention);
        await backend.saveSettings("channels", other.channels);
        await backend.saveSettings("welfare_keywords", other.welfare);
      }
      await reloadConfig();
      setMsg("Saved. New match runs use these settings; past runs keep the settings they were made with.");
    } catch (e) {
      setError(e);
    }
  };
  if (!fee || !other) return error ? <ErrorText error={error} /> : <Loading />;
  const wsum = Object.values(s.weights).reduce((a, b) => a + b, 0);

  return (
    <>
      <h1>Matching settings</h1>
      <section className="card">
        <h2>Weights (total {wsum})</h2>
        <p className="small muted">Scores are scaled to 0–100 whatever the total. Commission is not and cannot be a factor.</p>
        <div className="grid2">
          {(Object.keys(s.weights) as (keyof MatchSettings["weights"])[]).map((k) => (
            <Field key={k} label={`${k} (default ${DEFAULT_SETTINGS.weights[k]})`}>
              <input className="input" type="number" inputMode="numeric" min={0} value={s.weights[k]} onChange={(e) => setW(k, Number(e.target.value))} />
            </Field>
          ))}
        </div>
        <div className="grid2">
          <Field label="Budget tolerance (%)" hint="How far above the budget band a programme may be">
            <input className="input" type="number" inputMode="numeric" value={Math.round(s.budgetTolerance * 100)} onChange={(e) => setS({ ...s, budgetTolerance: Number(e.target.value) / 100 })} />
          </Field>
          <Field label="Minimum months before an intake" hint="Intakes sooner than this are too close to apply for">
            <input className="input" type="number" inputMode="numeric" value={s.minLeadMonths} onChange={(e) => setS({ ...s, minLeadMonths: Number(e.target.value) })} />
          </Field>
          <Field label="Diversity: maximum score drop for a different cost level">
            <input className="input" type="number" inputMode="numeric" value={s.diversityMaxDrop} onChange={(e) => setS({ ...s, diversityMaxDrop: Number(e.target.value) })} />
          </Field>
        </div>
      </section>

      <section className="card">
        <h2>Budget bands (TZS per year, tuition + living)</h2>
        {s.budgetBands.map((b, i) => (
          <div className="row" key={i}>
            <input className="input" style={{ maxWidth: 80 }} value={b.id} onChange={(e) => setBand(i, { id: e.target.value })} aria-label="Band ID" />
            <input className="input" style={{ maxWidth: 180 }} inputMode="numeric" value={b.minTzs} onChange={(e) => setBand(i, { minTzs: Number(e.target.value) })} aria-label="Minimum" />
            <span>to</span>
            <input className="input" style={{ maxWidth: 180 }} inputMode="numeric" value={b.maxTzs ?? ""} placeholder="no limit" onChange={(e) => setBand(i, { maxTzs: e.target.value ? Number(e.target.value) : null })} aria-label="Maximum" />
            <button className="btn small danger" onClick={() => setS({ ...s, budgetBands: s.budgetBands.filter((_, j) => j !== i) })}>
              Remove
            </button>
          </div>
        ))}
        <button className="btn small" onClick={() => setS({ ...s, budgetBands: [...s.budgetBands, { id: `b${s.budgetBands.length + 1}`, minTzs: 0, maxTzs: null }] })}>
          Add band
        </button>
      </section>

      <section className="card">
        <h2>Exchange rates (TZS per unit)</h2>
        <p className="small muted">Set the date of each rate; it is shown to students next to every converted amount. Source [TO FILL: e.g. Bank of Tanzania indicative rate].</p>
        {s.rates.map((r, i) => (
          <div className="row" key={i}>
            <input className="input" style={{ maxWidth: 90 }} value={r.currency} maxLength={3} onChange={(e) => setRate(i, { currency: e.target.value.toUpperCase() })} aria-label="Currency" />
            <input className="input" style={{ maxWidth: 140 }} inputMode="decimal" value={r.tzsPerUnit} onChange={(e) => setRate(i, { tzsPerUnit: Number(e.target.value) })} aria-label="TZS per unit" />
            <input className="input" style={{ maxWidth: 180 }} type="date" value={r.asOf} onChange={(e) => setRate(i, { asOf: e.target.value })} aria-label="Rate date" />
            <button className="btn small danger" onClick={() => setS({ ...s, rates: s.rates.filter((_, j) => j !== i) })}>
              Remove
            </button>
          </div>
        ))}
        <button className="btn small" onClick={() => setS({ ...s, rates: [...s.rates, { currency: "", tzsPerUnit: 0, asOf: new Date().toISOString().slice(0, 10) }] })}>
          Add rate
        </button>
      </section>

      <section className="card">
        <h2>File-opening fee</h2>
        <div className="grid2">
          <Field label="Amount (TZS)">
            <input className="input" inputMode="numeric" value={fee.amount} onChange={(e) => setFee({ ...fee, amount: Number(e.target.value) })} />
          </Field>
          <Field label="Validity (months)" hint="Consultations included for this long. Empty = not yet decided [TO FILL].">
            <input className="input" inputMode="numeric" value={fee.validity_months ?? ""} onChange={(e) => setFee({ ...fee, validity_months: e.target.value ? Number(e.target.value) : null })} />
          </Field>
        </div>
        <p className="small muted">Update the fee terms and disclosure text under Content if the amount changes. Current: TZS {fmtNum(config.fee.amount)}.</p>
      </section>

      <section className="card">
        <h2>How students pay</h2>
        <Field label="Payment mode">
          <select className="input" value={payMode} onChange={(e) => setPayMode(e.target.value as "manual" | "provider")}>
            <option value="manual">Manual: student pays TUSOME's mobile-money number and enters the reference; Finance confirms</option>
            <option value="provider">Payment provider: USSD push and card (only once an aggregator is contracted and configured)</option>
          </select>
        </Field>
        <p className="small muted">In manual mode, put the payment numbers in Content → "Manual payment instructions". Switch to the provider only after the aggregator is set up on the server, or payments will fail.</p>
      </section>

      <section className="card">
        <h2>Free first consultation</h2>
        <Check checked={free.enabled} onChange={(v) => setFree({ ...free, enabled: v })}>
          Offer one free consultation per phone number, bookable on the public site
        </Check>
        <Field label="Length (minutes)">
          <input className="input" inputMode="numeric" value={free.minutes} onChange={(e) => setFree({ ...free, minutes: Number(e.target.value) || 30 })} />
        </Field>
        <p className="small muted">Free bookings use the same consultation times as paid files. Edit the description under Content → "Free consultation".</p>
      </section>

      <section className="card">
        <h2>Uploads, retention, channels, welfare</h2>
        <div className="grid2">
          <Field label="Maximum upload size (MB)">
            <input className="input" inputMode="numeric" value={other.uploads.max_mb} onChange={(e) => setOther({ ...other, uploads: { max_mb: Number(e.target.value) } })} />
          </Field>
          <Field label="Delete unpaid abandoned requests after (months)" hint="[TO FILL / VERIFY with legal adviser]">
            <input className="input" inputMode="numeric" value={other.retention.abandoned_months} onChange={(e) => setOther({ ...other, retention: { abandoned_months: Number(e.target.value) } })} />
          </Field>
        </div>
        {["sms", "whatsapp", "email"].map((c) => (
          <Check key={c} checked={!!other.channels[c]} onChange={(v) => setOther({ ...other, channels: { ...other.channels, [c]: v } })}>
            Send notifications by {c}
          </Check>
        ))}
        <Field label="Welfare keywords (comma-separated; a match alerts the DRI)">
          <input className="input" value={other.welfare.join(", ")} onChange={(e) => setOther({ ...other, welfare: e.target.value.split(",").map((x) => x.trim()).filter(Boolean) })} />
        </Field>
      </section>

      {errors.length > 0 && (
        <Notice kind="bad">
          <ul>
            {errors.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        </Notice>
      )}
      {msg && <Notice kind="ok">{msg}</Notice>}
      <ErrorText error={error} />
      <button className="btn primary" disabled={errors.length > 0} onClick={save}>
        Save settings
      </button>
    </>
  );
}

const CONTENT_KEYS = [
  ["disclosure", "Disclosure (shown on landing, results, payment, receipt and footer)"],
  ["fee_terms", "Fee terms"],
  ["faq", "FAQ (use '## ' for questions)"],
  ["privacy", "Privacy notice"],
  ["regulated_notice", "Regulated-profession notice"],
  ["about", "About us page"],
  ["services", "Services page"],
  ["contact", "Contact details (footer)"],
  ["free_consultation", "Free consultation description"],
  ["manual_payment_instructions", "Manual payment instructions"],
  ["scholarships_note", "Scholarships notice"],
  ["tpl.intro_booked", "SMS: free consultation booked"],
  ["callback_consent", "Callback consent text"],
  ["dest.IN.guide", "Destination guide: India"],
  ["dest.PL.guide", "Destination guide: Poland"],
  ["dest.IT.guide", "Destination guide: Italy"],
  ["dest.TR.guide", "Destination guide: Turkey"],
  ["dest.MY.guide", "Destination guide: Malaysia"],
  ["dest.TZ.guide", "Destination guide: Tanzania"],
  ["tpl.save_progress", "SMS: save-progress link"],
  ["tpl.results_summary", "SMS: results summary"],
  ["tpl.payment_receipt", "SMS: payment receipt"],
  ["tpl.consultation_booked", "SMS: consultation booked"],
  ["tpl.consultation_reminder", "SMS: consultation reminder"],
  ["tpl.document_missing", "SMS: document missing"],
  ["tpl.stage_change", "SMS: stage change"],
  ["tpl.offer_received", "SMS: offer received"],
] as const;

function Content() {
  const { backend, config, reloadConfig } = useApp();
  const [key, setKey] = useState<string>("disclosure");
  const [lang, setLang] = useState<"en" | "sw">("en");
  const [uiKey, setUiKey] = useState("");
  const isUi = key === "ui";
  const fullKey = isUi ? `ui.${uiKey}` : key;
  const current = config.content[fullKey]?.[lang] ?? (isUi && uiKey ? "" : "");
  const [body, setBody] = useState(current);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  useEffect(() => {
    setBody(config.content[fullKey]?.[lang] ?? "");
    setMsg(null);
  }, [fullKey, lang, config.content]);

  const save = async () => {
    try {
      await backend.saveContent(fullKey, lang, body);
      await reloadConfig();
      setMsg("Saved. The version number has gone up; new consents record the new version.");
    } catch (e) {
      setError(e);
    }
  };

  return (
    <>
      <h1>Content</h1>
      <div className="filters">
        <select className="input" value={key} onChange={(e) => setKey(e.target.value)} aria-label="Text">
          {CONTENT_KEYS.map(([k, l]) => (
            <option key={k} value={k}>
              {l}
            </option>
          ))}
          <option value="ui">Interface string override…</option>
        </select>
        <select className="input" value={lang} onChange={(e) => setLang(e.target.value as "en" | "sw")} aria-label="Language">
          <option value="en">English</option>
          <option value="sw">Kiswahili</option>
        </select>
      </div>
      {isUi && (
        <Field label="Interface string" hint="Overrides the built-in text for this key. Leave the text empty to use the built-in text.">
          <select className="input" value={uiKey} onChange={(e) => setUiKey(e.target.value)}>
            <option value="">—</option>
            {Object.keys(en).map((k) => (
              <option key={k} value={k}>
                {k}: {en[k as keyof typeof en].slice(0, 60)}
              </option>
            ))}
          </select>
        </Field>
      )}
      <p className="small muted">Version {config.contentVersions[`${fullKey}.${lang}`] ?? 1}. Placeholders in SMS templates: {"{ref} {file_number} {receipt} {amount} {link}"}.</p>
      <textarea className="input" style={{ minHeight: 260 }} value={body} onChange={(e) => setBody(e.target.value)} aria-label="Text" />
      {msg && <Notice kind="ok">{msg}</Notice>}
      <ErrorText error={error} />
      <button className="btn primary" onClick={save} disabled={isUi && !uiKey}>
        Save
      </button>
    </>
  );
}

function IntroBookings() {
  const { backend } = useApp();
  const { staff } = useStaff();
  const [list, setList] = useState<IntroBooking[] | null>(null);
  const [error, setError] = useState<unknown>(null);
  const load = () => backend.introBookings().then(setList).catch(setError);
  useEffect(() => {
    load();
  }, [backend]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!list) return error ? <ErrorText error={error} /> : <Loading />;
  const upcoming = list.filter((b) => b.status === "booked").sort((a, b) => a.slot.startsAt.localeCompare(b.slot.startsAt));
  const past = list.filter((b) => b.status !== "booked");
  const name = (id: string) => staff.find((s) => s.id === id)?.name ?? "—";
  const update = (id: string, p: Parameters<typeof backend.updateIntro>[1]) => backend.updateIntro(id, p).then(load).catch(setError);
  const row = (b: IntroBooking) => (
    <tr key={b.id}>
      <td>
        {new Date(b.slot.startsAt).toLocaleString("en-GB", { timeZone: "Africa/Dar_es_Salaam", dateStyle: "medium", timeStyle: "short" })} EAT
        <div className="small muted">
          {b.slot.mode} · {name(b.slot.counsellorId)}
        </div>
      </td>
      <td>
        <strong>{b.name}</strong> <span className="pill">{b.lang.toUpperCase()}</span>
        <div>
          <a href={`tel:${b.phone}`}>{b.phone}</a>
        </div>
        {b.topic && <div className="small">{b.topic}</div>}
      </td>
      <td>
        <select className="input" style={{ minWidth: 130 }} value={b.status} onChange={(e) => update(b.id, { status: e.target.value as IntroBooking["status"] })} aria-label={`Outcome for ${b.name}`}>
          <option value="booked">Booked</option>
          <option value="done">Done</option>
          <option value="no_show">No-show</option>
          <option value="cancelled">Cancelled (frees the time)</option>
        </select>
      </td>
      <td>
        <textarea className="input" style={{ minHeight: 56, minWidth: 180 }} defaultValue={b.staffNote} onBlur={(e) => e.target.value !== b.staffNote && update(b.id, { staffNote: e.target.value })} aria-label={`Note for ${b.name}`} />
      </td>
    </tr>
  );
  const head = (
    <thead>
      <tr>
        <th>When</th>
        <th>Who</th>
        <th>Outcome</th>
        <th>Note</th>
      </tr>
    </thead>
  );
  return (
    <section className="card">
      <h2>Free first consultations ({upcoming.length} upcoming)</h2>
      <p className="small muted">Booked from the public site, one per phone number. After the session, record the outcome; if the person wants to continue, ask them to start their request so their answers are saved.</p>
      <ErrorText error={error} />
      {upcoming.length === 0 ? <p className="muted">No upcoming free consultations.</p> : <div className="table-wrap"><table>{head}<tbody>{upcoming.map(row)}</tbody></table></div>}
      {past.length > 0 && (
        <details>
          <summary>Past and cancelled ({past.length})</summary>
          <div className="table-wrap"><table>{head}<tbody>{past.map(row)}</tbody></table></div>
        </details>
      )}
    </section>
  );
}

function Slots() {
  const { backend } = useApp();
  const { me, staff } = useStaff();
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [form, setForm] = useState({ date: "", time: "10:00", minutes: 30, mode: "online" as Slot["mode"], location: "", counsellorId: me.id });
  const [error, setError] = useState<unknown>(null);
  const load = () => backend.slots().then(setSlots).catch(setError);
  useEffect(() => {
    load();
  }, [backend]); // eslint-disable-line react-hooks/exhaustive-deps
  const name = (id: string) => staff.find((s) => s.id === id)?.name ?? id;
  const add = async () => {
    const start = new Date(`${form.date}T${form.time}:00`);
    try {
      await backend.addSlot({ counsellorId: form.counsellorId, startsAt: start.toISOString(), endsAt: new Date(start.getTime() + form.minutes * 60_000).toISOString(), mode: form.mode, location: form.location });
      load();
    } catch (e) {
      setError(e);
    }
  };
  if (!slots) return <Loading />;
  return (
    <>
      <h1>Consultation times</h1>
      <IntroBookings />
      <div className="card">
        <div className="grid2">
          <Field label="Date">
            <input className="input" type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
          </Field>
          <Field label="Time">
            <input className="input" type="time" value={form.time} onChange={(e) => setForm({ ...form, time: e.target.value })} />
          </Field>
          <Field label="Minutes">
            <input className="input" inputMode="numeric" value={form.minutes} onChange={(e) => setForm({ ...form, minutes: Number(e.target.value) })} />
          </Field>
          <Field label="Mode">
            <select className="input" value={form.mode} onChange={(e) => setForm({ ...form, mode: e.target.value as Slot["mode"] })}>
              <option value="online">Online</option>
              <option value="in_person">In person</option>
            </select>
          </Field>
          <Field label="Location or link">
            <input className="input" value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} />
          </Field>
          {me.role !== "counsellor" && (
            <Field label="Counsellor">
              <select className="input" value={form.counsellorId} onChange={(e) => setForm({ ...form, counsellorId: e.target.value })}>
                {staff.filter((s) => s.role === "counsellor" || s.id === me.id).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </Field>
          )}
        </div>
        <button className="btn primary" disabled={!form.date} onClick={add}>
          Add time
        </button>
      </div>
      <ErrorText error={error} />
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>When</th>
              <th>Counsellor</th>
              <th>Mode</th>
              <th>Status</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {slots.sort((a, b) => a.startsAt.localeCompare(b.startsAt)).map((s) => (
              <tr key={s.id}>
                <td>{new Date(s.startsAt).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}</td>
                <td>{name(s.counsellorId)}</td>
                <td>
                  {s.mode} · {s.location}
                </td>
                <td>{s.booked ? <span className="pill ok">Booked</span> : "Free"}</td>
                <td>
                  {!s.booked && (
                    <button className="btn small danger" onClick={() => backend.removeSlot(s.id).then(load)}>
                      Remove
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

export default function Admin({ page }: { page: "professions" | "settings" | "content" | "slots" }) {
  if (page === "professions") return <Professions />;
  if (page === "settings") return <Settings />;
  if (page === "content") return <Content />;
  return <Slots />;
}
