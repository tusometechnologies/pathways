// Launch checklist (Admin, DRI). Checks what the app can see for itself and
// records sign-off for the steps outside it. Nothing here changes data except
// the sign-offs (settings key 'launch_checklist').
import { isListable, rateFor, type Programme, type UniversityRecord } from "@tusome/pathways-core";
import { useEffect, useState } from "react";
import type { StaffMember, StaffScholarship, Slot } from "../backend/types.ts";
import { useApp } from "../state.tsx";
import { ErrorText, Loading } from "../ui/kit.tsx";
import { useStaff } from "./StaffApp.tsx";

type Level = "ok" | "warn" | "block";
interface Item {
  level: Level;
  title: string;
  detail?: string;
  fix?: string;
}

const PLACEHOLDER = /\[(TO FILL|VERIFY)/i;
const ESSENTIAL_TEXTS = ["disclosure", "fee_terms", "privacy", "faq", "about", "services", "contact", "regulated_notice", "scholarships_note", "callback_consent"];

const OUTSIDE = [
  ["domain", "Domain and HTTPS set up; the app's address added to Supabase redirect URLs (staff invitations)"],
  ["smtp", "Email sender (SMTP) configured in Supabase for staff invitations and password resets"],
  ["beem", "Beem SMS keys and sender ID set for this project; a test code received on a real phone"],
  ["cron", "Scheduled jobs running: notify-dispatch (every minute), payment and scholarship alerts, consultation reminders, retention"],
  ["backups", "Supabase backups (point-in-time recovery) switched on for the production project"],
  ["privacy", "Privacy notice reviewed by the legal adviser; PDPA registration confirmed"],
  ["tra", "Accountant confirmed how fiscal (TRA EFD/VFD) receipts are issued for the file-opening fee"],
  ["kiswahili", "Kiswahili interface and texts reviewed by a TUSOME staff member"],
  ["phones", "Full journey tested on two low-end Android phones on mobile data"],
] as const;

type SignOff = Record<string, { by: string; at: string } | undefined>;

export default function Launch() {
  const { backend, config } = useApp();
  const { me } = useStaff();
  const [data, setData] = useState<{ progs: Programme[]; unis: UniversityRecord[]; sch: StaffScholarship[]; staff: StaffMember[] | null; slots: Slot[]; signoff: SignOff } | null>(null);
  const [error, setError] = useState<unknown>(null);

  const load = async () => {
    try {
      const [progs, unis, sch, slots, signoff] = await Promise.all([
        backend.programmes(),
        backend.universities(),
        backend.scholarships(),
        backend.slots(),
        backend.getSettings("launch_checklist"),
      ]);
      const staff = me.role === "admin" ? await backend.staffOverview() : null;
      setData({ progs, unis, sch, slots, staff, signoff: (signoff as SignOff) ?? {} });
    } catch (e) {
      setError(e);
    }
  };
  useEffect(() => {
    load();
  }, [backend]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!data) return error ? <ErrorText error={error} /> : <Loading />;
  const { progs, unis, sch, staff, slots, signoff } = data;
  const uni = new Map(unis.map((u) => [u.id, u]));
  const listed = progs.filter((p) => isListable(p, uni.get(p.universityId)));
  const today = new Date().toISOString().slice(0, 10);
  const items: Item[] = [];
  const add = (level: Level, title: string, detail?: string, fix?: string) => items.push({ level, title, detail, fix });

  add(backend.mode === "live" ? "ok" : "block", backend.mode === "live" ? "Running on the live database" : "This is the demo build", undefined, "Build with the production Supabase settings");

  const placeholderTexts = ESSENTIAL_TEXTS.concat(config.paymentsMode === "manual" ? ["manual_payment_instructions"] : [], config.freeConsultation.enabled ? ["free_consultation"] : [])
    .flatMap((k) => (["en", "sw"] as const).filter((l) => !config.content[k]?.[l] || PLACEHOLDER.test(config.content[k]?.[l] ?? "")).map((l) => `${k} (${l.toUpperCase()})`));
  add(placeholderTexts.length ? "block" : "ok", "Public texts complete", placeholderTexts.length ? `Still empty or marked [TO FILL]/[VERIFY]: ${placeholderTexts.join(", ")}` : undefined, "#/staff/content");

  const guides = ["IN", "PL", "IT", "TR", "MY", "TZ"].filter((c) => PLACEHOLDER.test(config.content[`dest.${c}.guide`]?.en ?? "") || PLACEHOLDER.test(config.content[`dest.${c}.guide`]?.sw ?? ""));
  add(guides.length ? "warn" : "ok", "Destination guides written", guides.length ? `Not finished (hidden from the public until then): ${guides.join(", ")}` : undefined, "#/staff/content");

  add(config.fee.validityMonths ? "ok" : "block", "File period decided", config.fee.validityMonths ? `${config.fee.validityMonths} months` : "How long the fee covers consultations is not set", "#/staff/settings");

  add(listed.length ? "ok" : "block", "Verified programmes in the catalogue", `${listed.length} shown to students`, "#/staff/catalogue");
  const demo = [...progs.filter((p) => p.isDemo), ...unis.filter((u) => u.isDemo), ...sch.filter((s) => s.isDemo)].length;
  add(demo ? "block" : "ok", "No DEMO records", demo ? `${demo} DEMO record(s) in the catalogue — delete or deactivate them` : undefined, "#/staff/catalogue");

  const missingRates = [...new Set(listed.map((p) => p.currency).filter((c) => c !== "TZS" && !rateFor(c, config.settings.rates)))];
  const oldRates = config.settings.rates.filter((r) => Date.parse(today) - Date.parse(r.asOf) > 31 * 86_400_000).map((r) => r.currency);
  add(missingRates.length ? "block" : oldRates.length ? "warn" : "ok", "Exchange rates", missingRates.length ? `No rate for ${missingRates.join(", ")}` : oldRates.length ? `Older than a month: ${oldRates.join(", ")}` : undefined, "#/staff/settings");

  const liveSch = sch.filter((s) => s.verified && s.active && !s.isDemo);
  add(liveSch.length ? "ok" : "warn", "Scholarships", liveSch.length ? `${liveSch.length} verified` : "None yet — the Scholarships page will say so", "#/staff/catalogue");

  if (staff) {
    const active = staff.filter((s) => s.active);
    const admins = active.filter((s) => s.role === "admin").length;
    const noMfa = active.filter((s) => !s.mfaEnrolled).map((s) => s.name);
    const editors = active.filter((s) => s.scholarshipEditor || s.role === "dri" || s.role === "admin").map((s) => s.name);
    add(admins >= 2 ? "ok" : "warn", "At least two active Admins", `${admins} now — a second Admin avoids lock-out`, "#/staff/team");
    add(active.some((s) => s.role === "counsellor") ? "ok" : "block", "Counsellors invited", undefined, "#/staff/team");
    add(noMfa.length ? "warn" : "ok", "Everyone has 2-factor set up", noMfa.length ? `Not yet: ${noMfa.join(", ")}` : undefined, "#/staff/team");
    add(staff.some((s) => s.active && s.scholarshipEditor) ? "ok" : "warn", "Scholarship owners (Joseph and Hamis) can edit scholarships", `Can edit now: ${editors.join(", ") || "—"}`, "#/staff/team");
  } else add("warn", "Staff checks", "Only an Admin can see the staff checks");

  const futureSlots = slots.filter((s) => s.startsAt > new Date().toISOString() && !s.booked).length;
  add(futureSlots ? "ok" : config.freeConsultation.enabled ? "block" : "warn", "Consultation times published", `${futureSlots} open in the future`, "#/staff/slots");

  add(config.whatsapp ? "ok" : "warn", "WhatsApp number", config.whatsapp ? config.whatsapp : "Not set: the WhatsApp and Call buttons are hidden", "Set VITE_TUSOME_WHATSAPP in the build");
  add(config.paymentsMode === "manual" ? "ok" : "warn", `Payments: ${config.paymentsMode === "manual" ? "manual (Finance confirms references)" : "payment provider"}`, config.paymentsMode === "provider" ? "Make sure the aggregator is configured on the server and tested with a real payment" : undefined, "#/staff/settings");

  const blocks = items.filter((i) => i.level === "block").length;
  const outsideDone = OUTSIDE.filter(([k]) => signoff[k]).length;
  const sign = async (k: string, done: boolean) => {
    const next = { ...signoff, [k]: done ? { by: me.name, at: new Date().toISOString() } : undefined };
    try {
      await backend.saveSettings("launch_checklist", next);
      setData({ ...data, signoff: next });
    } catch (e) {
      setError(e);
    }
  };

  return (
    <>
      <h1>Launch checklist</h1>
      <p className={`notice ${blocks || outsideDone < OUTSIDE.length ? "warn" : "ok"}`}>
        {blocks ? `${blocks} item(s) must be fixed before going public.` : "Nothing in the app blocks launch."} {outsideDone}/{OUTSIDE.length} outside steps signed off.
      </p>
      <section className="card">
        <h2>Checked by the app</h2>
        <ul className="checklist">
          {items.map((i) => (
            <li key={i.title} className={`check-${i.level}`}>
              <span className={`pill ${i.level === "ok" ? "ok" : i.level === "warn" ? "warn" : "bad"}`}>{i.level === "ok" ? "Ready" : i.level === "warn" ? "Check" : "Must fix"}</span>{" "}
              <strong>{i.title}</strong>
              {i.detail && <div className="small">{i.detail}</div>}
              {i.level !== "ok" && i.fix && <div className="small">{i.fix.startsWith("#") ? <a href={i.fix}>Fix this</a> : i.fix}</div>}
            </li>
          ))}
        </ul>
        <button className="btn small" onClick={load}>
          Check again
        </button>
      </section>
      <section className="card">
        <h2>Outside the app — sign off when done</h2>
        {OUTSIDE.map(([k, label]) => (
          <label className="check" key={k}>
            <input type="checkbox" checked={!!signoff[k]} onChange={(e) => sign(k, e.target.checked)} />
            <span>
              {label}
              {signoff[k] && (
                <span className="small muted">
                  {" "}
                  — {signoff[k]!.by}, {new Date(signoff[k]!.at).toLocaleDateString("en-GB")}
                </span>
              )}
            </span>
          </label>
        ))}
      </section>
      <ErrorText error={error} />
    </>
  );
}
