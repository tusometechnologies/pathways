// Demo backend: everything lives in this browser's localStorage. DEMO data
// only; no money moves and nothing leaves the device. It applies the same
// rules as the database (payment blockers, file numbers, consents are
// insert-only) so reviewers see the real behaviour.
import {
  budgetGap,
  emptyOfferInfo,
  findProfession,
  formatFileNumber,
  missingItems,
  needsGuardian,
  normalizePhone,
  runMatch,
  type AnalyticsRow,
  type DocType,
  type OfferInfo,
  type Profession,
  type Programme,
  type ScreeningAnswers,
  type Stage,
  type UniversityRecord,
} from "@tusome/pathways-core";
import { store } from "../lib/storage.ts";
import type { ContentMap } from "../i18n/index.tsx";
import { DEFAULT_CONTENT, DEFAULT_PROFESSIONS, LAUNCH_CONTENT, PUBLIC_PAGE_CONTENT, SCHOLARSHIP_BOOKING_CONTENT } from "./defaultContent.ts";
import { DEMO_PROGRAMMES, DEMO_SCHOLARSHIPS, DEMO_SETTINGS, DEMO_UNIVERSITIES } from "./demoData.ts";
import { completeness, currentConsents, docStatuses, toListed } from "./shared.ts";
import type {
  Alert,
  Backend,
  CallbackRequest,
  IntroBooking,
  StaffScholarship,
  ChangeRequest,
  ConsentEvent,
  Consultation,
  DocRecord,
  Followup,
  MatchRunSummary,
  Message,
  Note,
  Payment,
  Slot,
  StaffUser,
  StageEvent,
  StudentRequest,
} from "./types.ts";

interface State {
  v: 1;
  callbacks?: CallbackRequest[];
  intros?: IntroBooking[];
  scholarships?: StaffScholarship[];
  myRequestId: string | null;
  linked?: boolean;
  staffId: string | null;
  staffMfa: boolean;
  staff: (StaffUser & { active?: boolean; createdAt?: string; lastSignInAt?: string | null; invited?: boolean })[];
  requests: StudentRequest[];
  personal: Record<string, OfferInfo>;
  consents: Record<string, ConsentEvent[]>;
  documents: DocRecord[];
  payments: Payment[];
  followups: Record<string, Followup[]>;
  messages: Record<string, Message[]>;
  slots: Slot[];
  consultations: (Consultation & { requestId: string })[];
  changes: (ChangeRequest & { requestId: string })[];
  stages: Record<string, StageEvent[]>;
  notes: Record<string, Note[]>;
  runs: Record<string, MatchRunSummary[]>;
  alerts: Alert[];
  universities: UniversityRecord[];
  programmes: Programme[];
  professions: Profession[];
  settings: Record<string, unknown>;
  content: ContentMap;
  contentVersions: Record<string, number>;
  counters: Record<string, number>;
}

const KEY = "demo-state-v1";
const now = () => new Date().toISOString();
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36));
const wait = (ms = 120) => new Promise((r) => setTimeout(r, ms));
const ref = () => uid().replace(/-/g, "").slice(0, 8).toUpperCase();

const STAFF: StaffUser[] = [
  { id: "staff-admin", role: "admin", name: "Demo Admin", email: "admin@demo" },
  { id: "staff-dri", role: "dri", name: "Joseph (DRI, demo)", email: "dri@demo" },
  { id: "staff-c1", role: "counsellor", name: "Demo Counsellor Asha", email: "asha@demo", phone: "+255700000101" },
  { id: "staff-c2", role: "counsellor", name: "Demo Counsellor Baraka", email: "baraka@demo", phone: "+255700000102" },
  { id: "staff-fin", role: "finance", name: "Demo Finance", email: "finance@demo" },
];

const blankRequest = (over: Partial<StudentRequest>): StudentRequest => ({
  id: uid(),
  ref: ref(),
  fileNumber: null,
  stage: "enquiry",
  lang: "sw",
  leadSource: "",
  contactPhone: null,
  contactEmail: null,
  professionText: "",
  professionId: null,
  fields: [],
  answers: {},
  demographics: {},
  chosenProgrammeIds: [],
  chosenRank: null,
  screeningCompletedAt: null,
  resultsViewedAt: null,
  optionChosenAt: null,
  infoCompletedAt: null,
  paidAt: null,
  fileValidUntil: null,
  minor: false,
  noMatch: false,
  budgetGap: false,
  counsellorOverride: false,
  assignedCounsellor: null,
  createdAt: now(),
  isDemo: true,
  ...over,
});

const daysAgo = (d: number) => new Date(Date.now() - d * 86_400_000).toISOString();

/** A few fictional files so the staff dashboard has something to show. */
const sampleRequests = (): StudentRequest[] => {
  const a = (over: Partial<ScreeningAnswers>): Partial<ScreeningAnswers> => ({
    educationLevel: "acsee", yearCompleted: 2026, acseeDivision: 2, subjects: ["PCB"], resultsPending: false, studyLevel: "bachelor",
    startPref: "within_12m", destinations: ["IN"], openToAdvice: false, budgetBandId: "b2", payer: "family", languagePref: "english_only", passport: "none", ...over,
  });
  return [
    blankRequest({ ref: "DEMO0001", professionText: "Nurse", professionId: "nurse", fields: ["nursing"], answers: a({}), demographics: { region: "Mwanza" }, leadSource: "Facebook",
      screeningCompletedAt: daysAgo(9), resultsViewedAt: daysAgo(9), optionChosenAt: daysAgo(8), infoCompletedAt: daysAgo(7), paidAt: daysAgo(7), fileNumber: "SA-2026-001",
      stage: "applied", chosenProgrammeIds: ["dp-1"], chosenRank: "1", assignedCounsellor: "staff-c1", createdAt: daysAgo(10), contactPhone: "+255700000201" }),
    blankRequest({ ref: "DEMO0002", professionText: "Doctor", professionId: "doctor", fields: ["medicine"], answers: a({ destinations: ["PL", "TR"], budgetBandId: "b3" }), demographics: { region: "Arusha" }, leadSource: "School",
      screeningCompletedAt: daysAgo(5), resultsViewedAt: daysAgo(5), budgetGap: true, createdAt: daysAgo(5), contactPhone: "+255700000202", stage: "pathway_assessment" }),
    blankRequest({ ref: "DEMO0003", professionText: "Pilot", fields: [], answers: a({ destinations: [], openToAdvice: true }), demographics: { region: "Dodoma" }, leadSource: "TikTok",
      screeningCompletedAt: daysAgo(3), resultsViewedAt: daysAgo(3), noMatch: true, createdAt: daysAgo(3), contactEmail: "pilot@demo.example" }),
    blankRequest({ ref: "DEMO0004", professionText: "Software Engineer", professionId: "software_engineer", fields: ["computing"], answers: a({ destinations: ["MY", "IN"], subjects: ["PCM"] }), demographics: { region: "Dar es Salaam" }, leadSource: "WhatsApp",
      screeningCompletedAt: daysAgo(2), resultsViewedAt: daysAgo(2), optionChosenAt: daysAgo(2), chosenProgrammeIds: ["dp-18"], chosenRank: "tz", createdAt: daysAgo(2), contactPhone: "+255700000204", stage: "shortlist", minor: true }),
    blankRequest({ ref: "DEMO0005", professionText: "Accountant", professionId: "accountant", fields: ["accounting", "business"], answers: {}, createdAt: daysAgo(1), leadSource: "Friend or family", contactPhone: "+255700000205" }),
  ];
};

const initial = (): State => {
  const reqs = sampleRequests();
  const opened = reqs[0];
  return {
    v: 1,
    myRequestId: null,
    staffId: null,
    staffMfa: false,
    staff: STAFF,
    requests: reqs,
    personal: { [opened.id]: { ...emptyOfferInfo(), fullName: "DEMO Student One", dateOfBirth: "2005-03-14", sex: "female", phone: opened.contactPhone ?? "", address: "Demo Street 1", region: "Mwanza", passportToFollow: true } },
    consents: { [opened.id]: (["store", "share_universities", "no_guarantee", "fee_terms"] as const).map((kind) => ({ kind, granted: true, contentVersion: 1, givenByName: null, createdAt: daysAgo(7) })) },
    documents: [],
    payments: [{ id: uid(), requestId: opened.id, amount: 50000, method: "mpesa", msisdn: opened.contactPhone, status: "success", providerRef: "DEMO-REF-1", receiptNumber: "TSR-2026-00001", failureReason: null, createdAt: daysAgo(7) }],
    followups: { [opened.id]: [{ id: uid(), kind: "application_submitted", eventDate: daysAgo(4).slice(0, 10), description: "Application submitted to DEMO Western Hills University.", universityId: "du-in-1", visibleToStudent: true }] },
    messages: {},
    slots: [1, 2, 3, 6].map((d, i) => {
      const s = new Date(Date.now() + d * 86_400_000);
      s.setHours(10 + i, 0, 0, 0);
      return { id: uid(), counsellorId: i % 2 ? "staff-c2" : "staff-c1", startsAt: s.toISOString(), endsAt: new Date(s.getTime() + 30 * 60_000).toISOString(), mode: i % 2 ? "in_person" : "online", location: i % 2 ? "TUSOME office, Dar es Salaam (demo)" : "Google Meet (link sent by SMS)", booked: false };
    }),
    consultations: [],
    changes: [],
    stages: {},
    notes: {},
    runs: {},
    alerts: [
      { id: uid(), kind: "no_match", requestId: reqs[2].id, message: 'No verified programme for "Pilot".', createdAt: daysAgo(3), resolvedAt: null },
      { id: uid(), kind: "under_18", requestId: reqs[3].id, message: "Applicant is under 18: guardian details and consent are required.", createdAt: daysAgo(2), resolvedAt: null },
    ],
    universities: DEMO_UNIVERSITIES,
    programmes: DEMO_PROGRAMMES,
    professions: DEFAULT_PROFESSIONS,
    settings: {
      matching: DEMO_SETTINGS,
      fee: { amount: 50000, currency: "TZS", validity_months: 12 },
      uploads: { max_mb: 5 },
      channels: { sms: true, whatsapp: false, email: true },
      retention: { abandoned_months: 12 },
      welfare_keywords: ["unsafe", "sio salama", "abuse", "unyanyasaji", "danger", "hatari"],
      free_consultation: { enabled: true, minutes: 30 },
    },
    scholarships: DEMO_SCHOLARSHIPS,
    content: { ...DEFAULT_CONTENT, ...PUBLIC_PAGE_CONTENT, ...SCHOLARSHIP_BOOKING_CONTENT, ...LAUNCH_CONTENT },
    contentVersions: {},
    counters: { "file-2026": 1, "receipt-2026": 1 },
  };
};

let state: State = store.get<State>(KEY) ?? initial();
state.content = { ...PUBLIC_PAGE_CONTENT, ...SCHOLARSHIP_BOOKING_CONTENT, ...LAUNCH_CONTENT, ...state.content };
state.settings.free_consultation ??= { enabled: true, minutes: 30 };
state.scholarships ??= DEMO_SCHOLARSHIPS;
const save = () => store.set(KEY, state);

const req = (id: string) => {
  const r = state.requests.find((x) => x.id === id);
  if (!r) throw new Error("Request not found");
  return r;
};
const alert = (kind: string, requestId: string | null, message: string) =>
  state.alerts.unshift({ id: uid(), kind, requestId, message, createdAt: now(), resolvedAt: null });
const staffMe = () =>
  state.staffId && state.staffMfa ? state.staff.find((s) => s.id === state.staffId && s.active !== false) ?? null : null;
const requireStaff = (...roles: StaffUser["role"][]) => {
  const me = staffMe();
  if (!me || (roles.length && !roles.includes(me.role))) throw new Error("Not allowed");
  return me;
};
const canSee = (r: StudentRequest) => {
  const me = staffMe();
  return !!me && (me.role === "admin" || me.role === "dri" || (me.role === "counsellor" && r.assignedCounsellor === me.id));
};
const nextNumber = (name: string) => {
  const y = new Date().getFullYear();
  const k = `${name}-${y}`;
  state.counters[k] = (state.counters[k] ?? 0) + 1;
  return { y, n: state.counters[k] };
};

const fundingDocsAtOffer = (r: StudentRequest) =>
  state.programmes
    .filter((p) => r.chosenProgrammeIds.includes(p.id))
    .some((p) => state.universities.find((u) => u.id === p.universityId)?.fundingDocsAtOffer);

const listed = () => {
  const uni = new Map(state.universities.map((u) => [u.id, u]));
  return state.programmes
    .filter((p) => {
      const u = uni.get(p.universityId);
      return p.active && p.feeVerified && u?.approvedPartner && p.feeSourceUrl && p.feeLastChecked;
    })
    .map((p) => toListed(p, uni.get(p.universityId)!));
};

/** Mirrors public.payment_blockers() in the database. */
const blockers = (r: StudentRequest): string[] => {
  const info = state.personal[r.id] ?? emptyOfferInfo();
  const out = missingItems(
    { chosenProgrammeIds: r.chosenProgrammeIds, info, consents: currentConsents(state.consents[r.id] ?? []), docs: docStatuses(state.documents.filter((d) => d.requestId === r.id)),
      educationLevel: r.answers.educationLevel ?? "acsee", fundingDocsAtOffer: fundingDocsAtOffer(r) },
    "pay", new Date());
  if (r.fileNumber) out.unshift("already_open" as never);
  return out;
};

const completePayment = (pid: string, status: "success" | "failed", reason?: string) => {
  const p = state.payments.find((x) => x.id === pid);
  if (!p || p.status !== "pending") return;
  if (status === "failed") {
    p.status = "failed";
    p.failureReason = reason ?? "Declined";
  } else {
    const r = req(p.requestId);
    const f = nextNumber("file");
    const rc = nextNumber("receipt");
    p.status = "success";
    p.receiptNumber = `TSR-${rc.y}-${String(rc.n).padStart(5, "0")}`;
    r.fileNumber = formatFileNumber(f.y, f.n);
    r.paidAt = now();
    const months = (state.settings.fee as { validity_months?: number | null })?.validity_months ?? null;
    if (months) {
      const d = new Date();
      d.setMonth(d.getMonth() + months);
      r.fileValidUntil = d.toISOString().slice(0, 10);
    }
    if (["enquiry", "pathway_assessment", "shortlist"].includes(r.stage)) setStageInternal(r, "file_opened");
    alert("new_paid_file", r.id, `New paid file ${r.fileNumber}`);
  }
  save();
};

const setStageInternal = (r: StudentRequest, stage: Stage) => {
  if (r.stage === stage) return;
  (state.stages[r.id] ??= []).push({ fromStage: r.stage, toStage: stage, createdAt: now() });
  r.stage = stage;
};

const detail = (id: string) => {
  const r = req(id);
  const ids = new Set(r.chosenProgrammeIds);
  return {
    request: r,
    personal: state.personal[id] ?? { ...emptyOfferInfo(), phone: r.contactPhone ?? "", email: r.contactEmail ?? "" },
    consents: currentConsents(state.consents[id] ?? []),
    documents: state.documents.filter((d) => d.requestId === id),
    payments: state.payments.filter((p) => p.requestId === id),
    followups: state.followups[id] ?? [],
    messages: state.messages[id] ?? [],
    consultations: state.consultations.filter((c) => c.requestId === id),
    slots: state.slots.filter((s) => !s.booked && s.startsAt > now()),
    changeRequests: state.changes.filter((c) => c.requestId === id),
    stageHistory: state.stages[id] ?? [],
    programmes: listed().filter((p) => ids.has(p.id) || state.changes.some((c) => c.requestId === id && c.programmeIds.includes(p.id))),
    fundingDocsAtOffer: fundingDocsAtOffer(r),
  };
};

export const demoBackend: Backend = {
  mode: "demo",

  async getPublicConfig() {
    await wait(50);
    const fee = state.settings.fee as { amount: number; validity_months: number | null };
    return {
      settings: state.settings.matching as typeof DEMO_SETTINGS,
      fee: { amount: fee.amount, validityMonths: fee.validity_months },
      content: state.content,
      contentVersions: state.contentVersions,
      professions: state.professions,
      maxUploadMb: (state.settings.uploads as { max_mb: number }).max_mb,
      whatsapp: "+255700000100",
      sandbox: true,
      paymentsMode: (state.settings.payments as { mode?: string } | undefined)?.mode === "manual" ? "manual" : "provider",
      freeConsultation: { enabled: !!(state.settings.free_consultation as { enabled?: boolean } | undefined)?.enabled, minutes: Number((state.settings.free_consultation as { minutes?: number } | undefined)?.minutes ?? 30) },
    };
  },
  async listedProgrammes(ids) {
    return listed().filter((p) => ids.includes(p.id));
  },

  async browseProgrammes() {
    await wait(80);
    return listed();
  },
  async requestCallback(c) {
    await wait(300);
    const list = (state.callbacks ??= []);
    if (list.filter((x) => x.phone === c.phone && x.createdAt > new Date(Date.now() - 864e5).toISOString()).length >= 3)
      throw new Error("Too many requests for this number today. We will call you back.");
    list.unshift({ ...c, id: uid(), status: "new", handledBy: null, staffNote: "", createdAt: now() });
    alert("callback", null, `Callback requested by ${c.name} (${c.phone})${c.preferredTime ? `, ${c.preferredTime}` : ""}`);
    save();
  },
  async publicScholarships() {
    await wait(80);
    const day = new Date().toISOString().slice(0, 10);
    return (state.scholarships ?? []).filter((x) => x.verified && x.active && x.sourceUrl && x.lastChecked && (!x.deadline || x.deadline >= day));
  },
  async freeSlots() {
    await wait(80);
    const fc = state.settings.free_consultation as { enabled?: boolean };
    if (!fc?.enabled) return [];
    const soon = new Date(Date.now() + 2 * 3600_000).toISOString();
    const taken = new Set((state.intros ?? []).filter((b) => b.status !== "cancelled").map((b) => b.slot.id));
    return state.slots.filter((x) => !x.booked && !taken.has(x.id) && x.startsAt > soon).map(({ id, startsAt, endsAt, mode, location }) => ({ id, startsAt, endsAt, mode, location }));
  },
  async bookIntro(i) {
    await wait(300);
    if (!(state.settings.free_consultation as { enabled?: boolean })?.enabled) throw new Error("Free consultations are not available at the moment.");
    const slot = state.slots.find((x) => x.id === i.slotId);
    const list = (state.intros ??= []);
    if (!slot || slot.booked || list.some((b) => b.slot.id === i.slotId && b.status !== "cancelled")) throw new Error("This time has just been booked. Please choose another.");
    if (list.some((b) => b.phone === i.phone && b.status !== "cancelled"))
      throw new Error("This number already has a free consultation. A counsellor can book another one for you.");
    list.unshift({ id: uid(), name: i.name, phone: i.phone, topic: i.topic, lang: i.lang, consentVersion: i.consentVersion, status: "booked", staffNote: "", createdAt: now(),
      slot: { id: slot.id, startsAt: slot.startsAt, endsAt: slot.endsAt, mode: slot.mode, location: slot.location, counsellorId: slot.counsellorId } });
    alert("intro_booked", null, `Free consultation booked by ${i.name} (${i.phone})`);
    save();
  },
  async myRequest() {
    await wait(50);
    return state.myRequestId ? state.requests.find((r) => r.id === state.myRequestId) ?? null : null;
  },
  async createRequest(init) {
    await wait();
    const r = blankRequest({ ...init, isDemo: false });
    state.requests.unshift(r);
    state.myRequestId = r.id;
    save();
    return r;
  },
  async updateRequest(id, patch) {
    await wait(60);
    const r = req(id);
    if (r.fileNumber && patch.chosenProgrammeIds && patch.chosenProgrammeIds.join() !== r.chosenProgrammeIds.join())
      throw new Error("Your file is open: ask your counsellor to change your programmes");
    Object.assign(r, patch);
    save();
  },
  async addConsent(id, kind, opts = {}) {
    (state.consents[id] ??= []).push({ kind, granted: true, contentVersion: opts.contentVersion ?? null, givenByName: opts.givenByName ?? null, createdAt: now() });
    save();
  },
  async runMatch(id) {
    await wait(300);
    const r = req(id);
    const settings = state.settings.matching as typeof DEMO_SETTINGS;
    const prof = r.professionId ? state.professions.find((p) => p.id === r.professionId) ?? null : findProfession(r.professionText, state.professions);
    const fields = prof?.fields ?? r.fields;
    const input = { answers: r.answers as ScreeningAnswers, fields };
    const res = runMatch(input, state.programmes, state.universities, settings, new Date());
    const noMatch = res.noMatch || (res.shown.length === 0 && !res.tanzaniaOption);
    Object.assign(r, { fields, professionId: prof?.id ?? null, noMatch, budgetGap: budgetGap(input, state.programmes, state.universities, settings) });
    (state.runs[id] ??= []).unshift({
      id: uid(), createdAt: now(), engineVersion: res.engineVersion,
      shown: res.shown.map((s) => ({ programmeId: s.programmeId, score: s.score, factors: s.factors })),
      tanzaniaOption: res.tanzaniaOption?.programmeId ?? null, noMatch, excludedCount: res.excluded.length, fewerBecause: res.fewerBecause,
    });
    if (noMatch) alert("no_match", id, `No verified programme for "${r.professionText}".`);
    save();
    const ids = [...res.shown.map((s) => s.programmeId), ...(res.tanzaniaOption ? [res.tanzaniaOption.programmeId] : [])];
    return { shown: res.shown, tanzaniaOption: res.tanzaniaOption, fewerBecause: res.fewerBecause, noMatch, regulated: prof?.regulated ?? false, programmes: listed().filter((p) => ids.includes(p.id)) };
  },
  async requestCounsellor(id) {
    (state.messages[id] ??= []).push({ id: uid(), fromStaff: false, body: "I would like to talk to a counsellor before choosing.", createdAt: now() });
    alert("no_match", id, "Student asked to talk to a counsellor first.");
    save();
  },
  async savePersonal(id, info) {
    await wait(60);
    const r = req(id);
    const wasMinor = r.minor;
    state.personal[id] = info;
    r.minor = needsGuardian(info.dateOfBirth, new Date());
    if (r.minor && info.dateOfBirth && !wasMinor) alert("under_18", id, "Applicant is under 18: guardian details and consent are required.");
    save();
  },
  async uploadDocument(id, docType, file, onProgress) {
    for (const pct of [20, 60, 100]) {
      await wait(150);
      onProgress?.(pct);
    }
    const d: DocRecord = { id: uid(), requestId: id, docType, status: file ? "uploaded" : "to_follow", mime: file?.type ?? null, sizeBytes: file?.size ?? null, createdAt: now() };
    state.documents = state.documents.filter((x) => !(x.requestId === id && x.docType === docType));
    state.documents.push(d);
    save();
    return d;
  },
  async removeDocument(docId) {
    state.documents = state.documents.filter((d) => d.id !== docId);
    save();
  },
  async documentUrl() {
    return "data:text/plain;charset=utf-8," + encodeURIComponent("DEMO — the demo mode does not keep uploaded files.");
  },
  async startPayment(id, method, msisdn, reference) {
    await wait(400);
    const r = req(id);
    const b = blockers(r);
    if (b.length) return { paymentId: "", status: "blocked", blockers: b };
    const phone = method === "card" ? null : normalizePhone(msisdn ?? "");
    if ((state.settings.payments as { mode?: string } | undefined)?.mode === "manual") {
      const ref = (reference ?? "").trim().toUpperCase();
      if (!/^[A-Z0-9]{6,30}$/.test(ref)) return { paymentId: "", status: "failed", error: "invalid_reference" };
      if (state.payments.some((x) => x.providerRef?.toUpperCase() === ref && x.status !== "failed")) return { paymentId: "", status: "failed", error: "reference_used" };
      const waiting = state.payments.find((x) => x.requestId === id && x.status === "pending" && x.providerRef && !x.providerRef.startsWith("DEMO-"));
      if (waiting) return { paymentId: waiting.id, status: "pending" };
      const mp: Payment = { id: uid(), requestId: id, amount: (state.settings.fee as { amount: number }).amount, method, msisdn: phone, status: "pending", providerRef: ref, receiptNumber: null, failureReason: null, createdAt: now() };
      state.payments.push(mp);
      alert("manual_payment", null, `Payment to verify: TZS ${mp.amount} by ${method}, reference ${ref} from ${phone} (request ${r.ref})`);
      save();
      return { paymentId: mp.id, status: "pending" };
    }
    const p: Payment = { id: uid(), requestId: id, amount: (state.settings.fee as { amount: number }).amount, method, msisdn: phone, status: "pending", providerRef: `DEMO-${ref()}`, receiptNumber: null, failureReason: null, createdAt: now() };
    state.payments.push(p);
    save();
    const last = (phone ?? "").slice(-1);
    const outcome = method === "card" ? "success" : last === "1" ? "failed" : last === "2" ? "pending" : "success";
    if (outcome !== "pending") setTimeout(() => completePayment(p.id, outcome, "DEMO: declined"), 2500);
    return { paymentId: p.id, status: "pending" };
  },
  async getPayment(paymentId) {
    state = store.get<State>(KEY) ?? state;
    return state.payments.find((p) => p.id === paymentId) ?? null;
  },
  async fileDetail(id) {
    await wait(80);
    return detail(id);
  },
  async sendMessage(id, body, fromStaff = false) {
    (state.messages[id] ??= []).push({ id: uid(), fromStaff, body, createdAt: now() });
    const kws = (state.settings.welfare_keywords as string[]) ?? [];
    if (!fromStaff && kws.some((k) => body.toLowerCase().includes(k.toLowerCase())))
      alert("welfare_keyword", id, "A student message contains a welfare keyword. DRI to review.");
    save();
  },
  async bookConsultation(id, slotId) {
    const r = req(id);
    if (!r.fileNumber) throw new Error("Open your file to book consultations");
    const s = state.slots.find((x) => x.id === slotId);
    if (!s || s.booked || (state.intros ?? []).some((b) => b.slot.id === slotId && b.status !== "cancelled"))
      throw new Error("This time has just been booked. Please choose another.");
    s.booked = true;
    state.consultations.push({ id: uid(), requestId: id, slotId, status: "booked", startsAt: s.startsAt, mode: s.mode, location: s.location });
    save();
  },
  async requestProgrammeChange(id, programmeIds) {
    state.changes.push({ id: uid(), requestId: id, programmeIds, status: "pending", createdAt: now() });
    save();
  },
  async exportMyData() {
    const id = state.myRequestId;
    if (!id) return {};
    const d = detail(id);
    return { request: d.request, personal: d.personal, consents: state.consents[id] ?? [], documents: d.documents, payments: d.payments, messages: d.messages };
  },
  async requestDeletion(id) {
    alert("deletion_request", id, "Student asked for their data to be deleted.");
    save();
  },
  async sendCode() {
    await wait(300);
  },
  async verifyCode(contact, code) {
    await wait(300);
    if (code !== "123456") return false;
    if (state.myRequestId) {
      // Linking the contact to the current request (demo).
      state.linked = true;
      save();
      return true;
    }
    const phone = normalizePhone(contact);
    const r = state.requests.find((x) => (phone && x.contactPhone === phone) || x.contactEmail === contact.trim().toLowerCase());
    if (r) {
      state.myRequestId = r.id;
      state.linked = true;
    }
    save();
    return !!r;
  },
  async contactLinked() {
    return !!state.linked;
  },
  async signOutStudent() {
    state.linked = false;
    state.myRequestId = null;
    save();
  },

  // ---------------------------------------------------------------- staff
  async staffMe() {
    return staffMe();
  },
  async staffSignIn(email) {
    await wait(200);
    const s = state.staff.find((x) => x.email === email.trim().toLowerCase() && x.active !== false);
    if (s) {
      s.lastSignInAt = now();
      s.invited = false;
    }
    if (!s) throw new Error("Unknown demo account. Use admin@demo, dri@demo, asha@demo, baraka@demo or finance@demo.");
    state.staffId = s.id;
    state.staffMfa = false;
    save();
    return { needsMfa: true };
  },
  async staffVerifyMfa(code) {
    if (code !== "123456") throw new Error("Wrong code. In demo mode the code is 123456.");
    state.staffMfa = true;
    save();
    return staffMe()!;
  },
  async staffSignOut() {
    state.staffId = null;
    state.staffMfa = false;
    save();
  },
  async listStaff() {
    requireStaff();
    return state.staff.filter((s) => s.active !== false);
  },
  async staffOverview() {
    requireStaff("admin");
    return state.staff.map((s) => ({
      ...s, active: s.active !== false, createdAt: s.createdAt ?? daysAgo(30), lastSignInAt: s.invited ? null : s.lastSignInAt ?? daysAgo(1),
      mfaEnrolled: !s.invited, scholarshipEditor: !!s.scholarshipEditor,
      openFiles: state.requests.filter((r) => r.assignedCounsellor === s.id && !["arrived", "closed"].includes(r.stage)).length,
    }));
  },
  async inviteStaff(i) {
    requireStaff("admin");
    const email = i.email.trim().toLowerCase();
    const existing = state.staff.find((s) => s.email === email);
    if (existing?.active !== false && existing) throw new Error("This person is already an active staff member.");
    if (existing) Object.assign(existing, { role: i.role, name: i.fullName, phone: i.phone ?? null, active: true });
    else state.staff.push({ id: uid(), role: i.role, name: i.fullName, phone: i.phone ?? null, email, active: true, createdAt: now(), invited: true });
    save();
  },
  async updateStaff(id, p) {
    requireStaff("admin");
    const s = state.staff.find((x) => x.id === id);
    if (!s) throw new Error("Staff member not found.");
    const losesAdmin = s.role === "admin" && s.active !== false && ((p.role && p.role !== "admin") || p.active === false);
    if (losesAdmin && !state.staff.some((x) => x.id !== id && x.role === "admin" && x.active !== false))
      throw new Error("There must be at least one active Admin");
    if (p.role !== undefined) s.role = p.role;
    if (p.name !== undefined) s.name = p.name;
    if (p.phone !== undefined) s.phone = p.phone;
    if (p.active !== undefined) s.active = p.active;
    if (p.scholarshipEditor !== undefined) s.scholarshipEditor = p.scholarshipEditor;
    save();
  },
  async resendInvite() {
    requireStaff("admin");
  },
  async staffAcceptInvite() {
    return false;
  },
  async staffSetPassword() {},
  async inbox() {
    requireStaff("admin", "dri", "counsellor");
    const names = new Map(state.programmes.map((p) => [p.id, p.name]));
    return state.requests.filter(canSee).map((r) => {
      const docs = state.documents.filter((d) => d.requestId === r.id);
      const lastRun = state.runs[r.id]?.[0];
      return {
        id: r.id, ref: r.ref, fileNumber: r.fileNumber, stage: r.stage, createdAt: r.createdAt, updatedAt: r.createdAt,
        professionText: r.professionText, level: r.answers.studyLevel ?? "", budgetBandId: r.answers.budgetBandId ?? "",
        destinations: r.answers.destinations ?? [], openToAdvice: !!r.answers.openToAdvice,
        topMatches: (lastRun?.shown.map((s) => names.get(s.programmeId) ?? s.programmeId) ?? r.chosenProgrammeIds.map((id) => names.get(id) ?? id)).slice(0, 3),
        completeness: completeness(r, state.personal[r.id] ?? null, currentConsents(state.consents[r.id] ?? []), docs, fundingDocsAtOffer(r)),
        contactPhone: r.contactPhone, contactEmail: r.contactEmail, assignedCounsellor: r.assignedCounsellor,
        flags: { minor: r.minor, regulated: !!state.professions.find((p) => p.id === r.professionId)?.regulated, noMatch: r.noMatch, budgetGap: r.budgetGap,
          paymentPending: state.payments.some((p) => p.requestId === r.id && p.status === "pending") },
        isDemo: r.isDemo,
      };
    });
  },
  async staffFile(id) {
    requireStaff("admin", "dri", "counsellor");
    const r = req(id);
    if (!canSee(r)) throw new Error("Not allowed");
    return {
      ...detail(id),
      notes: state.notes[id] ?? [],
      matchRuns: state.runs[id] ?? [],
      consentLog: state.consents[id] ?? [],
      alerts: state.alerts.filter((a) => a.requestId === id),
      universities: state.universities.map((u) => ({ id: u.id, name: u.name })),
    };
  },
  async assignCounsellor(id, counsellorId) {
    requireStaff("admin", "dri");
    req(id).assignedCounsellor = counsellorId;
    save();
  },
  async setStage(id, stage) {
    requireStaff("admin", "dri", "counsellor");
    const r = req(id);
    setStageInternal(r, stage);
    if (stage === "applied" && !r.screeningCompletedAt) r.screeningCompletedAt = now();
    save();
  },
  async addNote(id, body) {
    const me = requireStaff("admin", "dri", "counsellor");
    (state.notes[id] ??= []).unshift({ id: uid(), author: me.name, body, createdAt: now() });
    save();
  },
  async notifyMissingDocs(id) {
    requireStaff("admin", "dri", "counsellor");
    (state.notes[id] ??= []).unshift({ id: uid(), author: "System", body: "Missing-document reminder sent (demo: not actually sent).", createdAt: now() });
    save();
  },
  async addFollowup(id, f) {
    requireStaff("admin", "dri", "counsellor");
    (state.followups[id] ??= []).unshift({ ...f, id: uid() });
    save();
  },
  async uploadOfferLetter(id, file) {
    requireStaff("admin", "dri", "counsellor");
    state.documents.push({ id: uid(), requestId: id, docType: "offer_letter" as DocType, status: "uploaded", mime: file.type, sizeBytes: file.size, createdAt: now() });
    save();
  },
  async decideChange(changeId, approve) {
    requireStaff("admin", "dri", "counsellor");
    const c = state.changes.find((x) => x.id === changeId);
    if (!c || c.status !== "pending") throw new Error("Already decided");
    c.status = approve ? "approved" : "declined";
    if (approve) Object.assign(req(c.requestId), { chosenProgrammeIds: c.programmeIds, counsellorOverride: true });
    save();
  },
  async resolveAlert(alertId) {
    requireStaff();
    const a = state.alerts.find((x) => x.id === alertId);
    if (a) a.resolvedAt = now();
    save();
  },
  async alerts() {
    requireStaff("admin", "dri", "counsellor");
    return state.alerts.filter((a) => !a.requestId || canSee(req(a.requestId)));
  },
  async universities() {
    requireStaff();
    return state.universities;
  },
  async saveUniversity(u) {
    requireStaff("admin", "dri");
    if (u.recognitionStatus === "recognised" && !u.recognitionCheckedOn) throw new Error("A recognised university needs a check date.");
    const i = state.universities.findIndex((x) => x.id === u.id);
    if (i >= 0) state.universities[i] = u;
    else state.universities.push({ ...u, id: u.id || uid() });
    save();
  },
  async programmes() {
    requireStaff();
    return state.programmes;
  },
  async saveProgramme(p) {
    requireStaff("admin", "dri");
    if (p.feeVerified && (!p.feeSourceUrl || !p.feeLastChecked)) throw new Error("Verified fees need a source and a 'last checked' date.");
    const i = state.programmes.findIndex((x) => x.id === p.id);
    if (i >= 0) state.programmes[i] = p;
    else state.programmes.push({ ...p, id: p.id || uid() });
    save();
  },
  async saveProfession(p) {
    requireStaff("admin", "dri");
    const i = state.professions.findIndex((x) => x.id === p.id);
    if (i >= 0) state.professions[i] = p;
    else state.professions.push(p);
    save();
  },
  async saveSettings(key, value) {
    requireStaff("admin", "dri");
    state.settings[key] = value;
    save();
  },
  async getSettings(key) {
    return state.settings[key];
  },
  async saveContent(key, lang, body) {
    requireStaff("admin", "dri");
    state.content = { ...state.content, [key]: { ...state.content[key], [lang]: body } };
    state.contentVersions[`${key}.${lang}`] = (state.contentVersions[`${key}.${lang}`] ?? 1) + 1;
    save();
  },
  async financePayments() {
    requireStaff("admin", "dri", "finance");
    return state.payments
      .map((p) => {
        const r = req(p.requestId);
        return { id: p.id, fileNumber: r.fileNumber, ref: r.ref, amount: p.amount, method: p.method, provider: p.providerRef?.startsWith("DEMO-") ? "demo" : "manual", providerRef: p.providerRef, msisdn: p.msisdn, status: p.status, failureReason: p.failureReason, receiptNumber: p.receiptNumber, createdAt: p.createdAt };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },
  async confirmManualPayment(paymentId) {
    requireStaff("admin", "finance");
    completePayment(paymentId, "success");
  },
  async rejectManualPayment(paymentId, reason) {
    requireStaff("admin", "finance");
    if (!reason.trim()) throw new Error("Give a reason the student will understand");
    completePayment(paymentId, "failed", reason);
  },
  async recordRefund(paymentId) {
    requireStaff("admin", "finance");
    const p = state.payments.find((x) => x.id === paymentId);
    if (!p || p.status !== "success") throw new Error("Only a successful payment can be refunded");
    p.status = "refunded";
    save();
  },
  async analyticsRows(): Promise<AnalyticsRow[]> {
    const me = requireStaff();
    const uniName = (pid: string) => state.universities.find((u) => u.id === state.programmes.find((p) => p.id === pid)?.universityId)?.name;
    return state.requests
      .filter((r) => me.role !== "counsellor" || r.assignedCounsellor === me.id)
      .map((r) => {
        const fu = state.followups[r.id] ?? [];
        return {
          studentId: r.fileNumber ?? r.ref,
          steps: Object.fromEntries(Object.entries({
            started: r.createdAt, screening_completed: r.screeningCompletedAt, results_viewed: r.resultsViewedAt, option_chosen: r.optionChosenAt,
            info_completed: r.infoCompletedAt, paid: r.paidAt,
            applied: ["applied", "offer_received", "accepted_deposit", "visa", "pre_departure", "arrived"].includes(r.stage) ? r.paidAt : null,
            offer: ["offer_received", "accepted_deposit", "visa", "pre_departure", "arrived"].includes(r.stage) ? r.paidAt : null,
            enrolled: r.stage === "arrived" ? r.paidAt : null,
          }).filter(([, v]) => !!v)),
          profession: state.professions.find((p) => p.id === r.professionId)?.nameEn ?? r.professionText,
          fields: r.fields, level: r.answers.studyLevel ?? "", destinations: r.answers.destinations ?? [], openToAdvice: !!r.answers.openToAdvice,
          budgetBandId: r.answers.budgetBandId ?? "", region: r.demographics.region ?? "", leadSource: r.leadSource, counsellorId: r.assignedCounsellor,
          intake: r.answers.startPref ?? null, noMatch: r.noMatch, budgetGap: r.budgetGap,
          chosenRank: r.chosenRank === "tz" ? "tz" : r.chosenRank ? (Number(r.chosenRank) as 1 | 2 | 3) : null,
          counsellorOverride: r.counsellorOverride,
          payments: state.payments.filter((p) => p.requestId === r.id).map((p) => ({ amount: p.amount, status: p.status, at: p.createdAt })),
          register: {
            pathwayAssessmentDate: r.screeningCompletedAt?.slice(0, 10) ?? null,
            shortlistedUniversities: [...new Set(r.chosenProgrammeIds.map(uniName).filter((x): x is string => !!x))],
            applicationDate: fu.find((f) => f.kind === "application_submitted")?.eventDate ?? null,
            offers: fu.filter((f) => f.kind === "offer_received").map((f) => state.universities.find((u) => u.id === f.universityId)?.name ?? ""),
            acceptedUniversity: state.universities.find((u) => u.id === fu.find((f) => f.kind === "accepted")?.universityId)?.name ?? null,
            visaStatus: fu.find((f) => f.kind === "visa_update")?.description ?? null,
            consentOnFile: currentConsents(state.consents[r.id] ?? []).store,
          },
        };
      });
  },
  async introBookings() {
    requireStaff("admin", "dri", "counsellor");
    return (state.intros ?? []).map((b) => ({ ...b }));
  },
  async updateIntro(id, p) {
    requireStaff("admin", "dri", "counsellor");
    const b = (state.intros ?? []).find((x) => x.id === id);
    if (!b) throw new Error("Not found");
    Object.assign(b, p);
    save();
  },
  async scholarships() {
    requireStaff();
    return (state.scholarships ?? []).map((x) => ({ ...x }));
  },
  async saveScholarship(x) {
    const me = requireStaff();
    if (me.role !== "admin" && me.role !== "dri" && !me.scholarshipEditor) throw new Error("Not allowed");
    if (x.verified && (!x.sourceUrl || !x.lastChecked)) throw new Error("A verified scholarship needs a source and a 'last checked' date.");
    const list = (state.scholarships ??= []);
    const i = list.findIndex((y) => y.id === x.id);
    if (i >= 0) list[i] = x;
    else list.push({ ...x, id: x.id || uid() });
    save();
  },
  async callbacks() {
    requireStaff("admin", "dri", "counsellor");
    return (state.callbacks ?? []).map((c) => ({ ...c }));
  },
  async updateCallback(id, p) {
    const me = requireStaff("admin", "dri", "counsellor");
    const c = (state.callbacks ?? []).find((x) => x.id === id);
    if (!c) throw new Error("Not found");
    if (p.status && p.status !== c.status && !c.handledBy) c.handledBy = me.id;
    Object.assign(c, p);
    save();
  },
  async slots() {
    requireStaff();
    return state.slots;
  },
  async addSlot(s) {
    requireStaff("admin", "dri", "counsellor");
    state.slots.push({ ...s, id: uid(), booked: false });
    save();
  },
  async removeSlot(id) {
    requireStaff("admin", "dri", "counsellor");
    state.slots = state.slots.filter((s) => s.id !== id || s.booked);
    save();
  },
};

/** Clears the demo data (used by tests and the "Reset demo" button). */
export const resetDemo = () => {
  state = initial();
  save();
};
