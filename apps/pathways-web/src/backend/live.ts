// Live backend: Supabase Auth, Postgres (row-level security), Storage and the
// Edge Functions in supabase/functions. Students start with an anonymous
// session, then link a phone (SMS code) or email so they can return.
import { createClient } from "@supabase/supabase-js";
import {
  emptyOfferInfo,
  normalizePhone,
  professionFromRow,
  professionToRow,
  programmeFromRow,
  programmeToRow,
  settingsFromValue,
  universityFromRow,
  universityToRow,
  scholarshipFromRow,
  scholarshipToRow,
  type AnalyticsRow,
  type OfferInfo,
} from "@tusome/pathways-core";
import type { ContentMap } from "../i18n/index.tsx";
import { completeness, currentConsents, listedFromRow } from "./shared.ts";
import type {
  Backend,
  ConsentEvent,
  DocRecord,
  Followup,
  Payment,
  RequestPatch,
  StaffFile,
  StaffUser,
  StudentFileDetail,
  StudentRequest,
} from "./types.ts";

const url = import.meta.env.VITE_SUPABASE_URL as string;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string;
export const supabase = createClient(url, anonKey, { auth: { persistSession: true, autoRefreshToken: true } });

type Row = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

const must = <R extends { data: unknown; error: { message: string } | null }>(r: R): NonNullable<R["data"]> => {
  if (r.error) throw new Error(r.error.message);
  return r.data as NonNullable<R["data"]>;
};

const requestFromRow = (r: Row): StudentRequest => ({
  id: r.id,
  ref: r.ref,
  fileNumber: r.file_number,
  stage: r.stage,
  lang: r.lang,
  leadSource: r.lead_source ?? "",
  contactPhone: r.contact_phone,
  contactEmail: r.contact_email,
  professionText: r.profession_text ?? "",
  professionId: r.profession_id,
  fields: r.fields ?? [],
  answers: r.answers ?? {},
  demographics: r.demographics ?? {},
  chosenProgrammeIds: r.chosen_programme_ids ?? [],
  chosenRank: r.chosen_rank,
  screeningCompletedAt: r.screening_completed_at,
  resultsViewedAt: r.results_viewed_at,
  optionChosenAt: r.option_chosen_at,
  infoCompletedAt: r.info_completed_at,
  paidAt: r.paid_at,
  fileValidUntil: r.file_valid_until,
  minor: r.minor,
  noMatch: r.no_match,
  budgetGap: r.budget_gap,
  counsellorOverride: r.counsellor_override,
  assignedCounsellor: r.assigned_counsellor,
  createdAt: r.created_at,
  isDemo: r.is_demo,
});

const patchToRow = (p: RequestPatch): Row => {
  const map: Record<string, string> = {
    lang: "lang", leadSource: "lead_source", contactPhone: "contact_phone", contactEmail: "contact_email", professionText: "profession_text",
    professionId: "profession_id", fields: "fields", answers: "answers", demographics: "demographics", chosenProgrammeIds: "chosen_programme_ids",
    chosenRank: "chosen_rank", screeningCompletedAt: "screening_completed_at", resultsViewedAt: "results_viewed_at",
    optionChosenAt: "option_chosen_at", infoCompletedAt: "info_completed_at",
  };
  return Object.fromEntries(Object.entries(p).map(([k, v]) => [map[k], v]));
};

const personalFromRow = (r: Row | null, req: StudentRequest): OfferInfo =>
  r
    ? {
        fullName: r.full_name, dateOfBirth: r.date_of_birth ?? "", sex: r.sex, nationality: r.nationality, phone: r.phone, email: r.email,
        address: r.address, region: r.region, passportNumber: r.passport_number, passportIssue: r.passport_issue ?? "", passportExpiry: r.passport_expiry ?? "",
        passportToFollow: r.passport_to_follow, guardian: r.guardian, englishMedium: r.english?.medium ?? null, englishTest: r.english?.test ?? "",
        englishScore: r.english?.score ?? "", statement: r.statement, fundingPlan: r.funding_plan, emergency: r.emergency,
      }
    : { ...emptyOfferInfo(), phone: req.contactPhone ?? "", email: req.contactEmail ?? "" };

const docFromRow = (d: Row): DocRecord => ({ id: d.id, requestId: d.request_id, docType: d.doc_type, status: d.status, mime: d.mime, sizeBytes: d.size_bytes, createdAt: d.created_at });
const paymentFromRow = (p: Row): Payment => ({ id: p.id, requestId: p.request_id, amount: p.amount, method: p.method, msisdn: p.msisdn, status: p.status, providerRef: p.provider_ref, receiptNumber: p.receipt_number, failureReason: p.failure_reason, createdAt: p.created_at });
const consentFromRow = (c: Row): ConsentEvent => ({ kind: c.kind, granted: c.granted, contentVersion: c.content_version, givenByName: c.given_by_name, createdAt: c.created_at });
const followupFromRow = (f: Row): Followup => ({ id: f.id, kind: f.kind, eventDate: f.event_date, description: f.description, universityId: f.university_id, visibleToStudent: f.visible_to_student });

const ensureSession = async () => {
  const { data } = await supabase.auth.getSession();
  if (!data.session) must(await supabase.auth.signInAnonymously());
};

const fn = async <T>(name: string, body: Record<string, unknown>): Promise<T> => {
  const { data, error } = await supabase.functions.invoke(name, { body });
  if (error) {
    const ctx = (error as { context?: Response }).context;
    const detail = ctx && typeof ctx.json === "function" ? await ctx.json().catch(() => null) : null;
    if (detail) return detail as T;
    throw new Error(error.message);
  }
  return data as T;
};

const studentDetail = async (id: string): Promise<StudentFileDetail> => {
  const r = requestFromRow(must(await supabase.from("requests").select("*").eq("id", id).single()));
  const [personal, consents, docs, pays, fus, msgs, cons, slots, changes, stages] = await Promise.all([
    supabase.from("request_personal").select("*").eq("request_id", id).maybeSingle(),
    supabase.from("consents").select("*").eq("request_id", id).order("created_at"),
    supabase.from("documents").select("*").eq("request_id", id),
    supabase.from("payments").select("*").eq("request_id", id).order("created_at"),
    supabase.from("followups").select("*").eq("request_id", id).order("event_date", { ascending: false }),
    supabase.from("messages").select("*").eq("request_id", id).order("created_at"),
    supabase.from("consultations").select("*, consultation_slots(starts_at, mode, location)").eq("request_id", id),
    supabase.from("open_slots").select("*").order("starts_at").limit(30),
    supabase.from("programme_change_requests").select("*").eq("request_id", id).order("created_at"),
    supabase.from("stage_history").select("*").eq("request_id", id).order("created_at"),
  ]);
  const progIds = [...new Set([...r.chosenProgrammeIds, ...(changes.data ?? []).flatMap((c: Row) => c.programme_ids)])];
  const programmes = progIds.length ? (must(await supabase.from("listed_programmes").select("*").in("id", progIds)) as Row[]).map(listedFromRow) : [];
  const consentLog = (consents.data ?? []).map(consentFromRow);
  return {
    request: r,
    personal: personalFromRow(personal.data, r),
    consents: currentConsents(consentLog),
    documents: (docs.data ?? []).map(docFromRow),
    payments: (pays.data ?? []).map(paymentFromRow),
    followups: (fus.data ?? []).map(followupFromRow),
    messages: (msgs.data ?? []).map((m: Row) => ({ id: m.id, fromStaff: m.from_staff, body: m.body, createdAt: m.created_at })),
    consultations: (cons.data ?? []).map((c: Row) => ({ id: c.id, slotId: c.slot_id, status: c.status, startsAt: c.consultation_slots?.starts_at, mode: c.consultation_slots?.mode, location: c.consultation_slots?.location })),
    slots: (slots.data ?? []).map((s: Row) => ({ id: s.id, counsellorId: s.counsellor_id, startsAt: s.starts_at, endsAt: s.ends_at, mode: s.mode, location: s.location, booked: false })),
    changeRequests: (changes.data ?? []).map((c: Row) => ({ id: c.id, programmeIds: c.programme_ids, status: c.status, createdAt: c.created_at })),
    stageHistory: (stages.data ?? []).map((s: Row) => ({ fromStage: s.from_stage, toStage: s.to_stage, createdAt: s.created_at })),
    programmes,
    fundingDocsAtOffer: programmes.some((p) => r.chosenProgrammeIds.includes(p.id) && p.fundingDocsAtOffer),
  };
};

const me = async (): Promise<StaffUser | null> => {
  const { data: u } = await supabase.auth.getUser();
  if (!u.user) return null;
  const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (aal?.currentLevel !== "aal2") return null;
  const { data } = await supabase.from("staff").select("*").eq("user_id", u.user.id).eq("active", true).maybeSingle();
  return data ? { id: data.user_id, role: data.role, name: data.full_name, phone: data.phone, email: data.email, scholarshipEditor: !!data.scholarship_editor } : null;
};

export const liveBackend: Backend = {
  mode: "live",

  async getPublicConfig() {
    const [settings, content, profs] = await Promise.all([
      supabase.from("settings").select("key, value"),
      supabase.from("content").select("key, lang, body, version"),
      supabase.from("professions").select("*").eq("active", true).order("name_en"),
    ]);
    const s = Object.fromEntries((settings.data ?? []).map((r: Row) => [r.key, r.value]));
    const map: ContentMap = {};
    const versions: Record<string, number> = {};
    for (const c of (content.data ?? []) as Row[]) {
      map[c.key] = { ...map[c.key], [c.lang]: c.body };
      versions[`${c.key}.${c.lang}`] = c.version;
    }
    return {
      settings: settingsFromValue(s.matching),
      fee: { amount: Number(s.fee?.amount ?? 50000), validityMonths: s.fee?.validity_months ?? null },
      content: map,
      contentVersions: versions,
      professions: (profs.data ?? []).map(professionFromRow),
      maxUploadMb: Number(s.uploads?.max_mb ?? 5),
      whatsapp: (import.meta.env.VITE_TUSOME_WHATSAPP as string) || null,
      sandbox: !!s.channels?.payments_sandbox || (import.meta.env.VITE_PAYMENTS_SANDBOX as string) === "1",
      freeConsultation: { enabled: !!s.free_consultation?.enabled, minutes: Number(s.free_consultation?.minutes ?? 30) },
      paymentsMode: s.payments?.mode === "provider" ? "provider" : "manual",
    };
  },
  async listedProgrammes(ids) {
    if (!ids.length) return [];
    return (must(await supabase.from("listed_programmes").select("*").in("id", ids)) as Row[]).map(listedFromRow);
  },

  async browseProgrammes() {
    return (must(await supabase.from("listed_programmes").select("*").order("name")) as Row[]).map(listedFromRow);
  },
  async requestCallback(c) {
    // Insert only: the public may not read callback requests back.
    must(await supabase.from("callback_requests").insert({
      name: c.name, phone: c.phone, preferred_time: c.preferredTime, topic: c.topic, lang: c.lang, consent: true, consent_version: c.consentVersion,
    }));
  },
  async publicScholarships() {
    return (must(await supabase.from("listed_scholarships").select("*").order("deadline", { ascending: true, nullsFirst: false })) as Row[]).map(scholarshipFromRow);
  },
  async freeSlots() {
    return (must(await supabase.from("free_slots").select("*").order("starts_at")) as Row[]).map((r) => ({ id: r.id, startsAt: r.starts_at, endsAt: r.ends_at, mode: r.mode, location: r.location }));
  },
  async bookIntro(i) {
    must(await supabase.rpc("book_intro", { slot: i.slotId, p_name: i.name, p_phone: i.phone, p_topic: i.topic, p_lang: i.lang, p_consent: true, p_consent_version: i.consentVersion }));
  },
  async myRequest() {
    const { data: s } = await supabase.auth.getSession();
    if (!s.session) return null;
    const { data } = await supabase.from("requests").select("*").eq("user_id", s.session.user.id).order("created_at", { ascending: false }).limit(1);
    return data?.[0] ? requestFromRow(data[0]) : null;
  },
  async createRequest(init) {
    await ensureSession();
    return requestFromRow(must(await supabase.from("requests").insert(patchToRow(init)).select("*").single()));
  },
  async updateRequest(id, patch) {
    must(await supabase.from("requests").update(patchToRow(patch)).eq("id", id));
  },
  async addConsent(id, kind, o = {}) {
    const { data: u } = await supabase.auth.getUser();
    must(await supabase.from("consents").insert({
      request_id: id, kind, content_key: o.contentKey ?? null, content_version: o.contentVersion ?? null, lang: o.lang ?? null,
      given_by_name: o.givenByName ?? null, given_by_relationship: o.givenByRelationship ?? null, created_by: u.user?.id,
    }));
  },
  async runMatch(id) {
    const r = await fn<Row>("match", { requestId: id });
    if (r.error) throw new Error(r.error);
    return { ...r, programmes: (r.programmes ?? []).map(listedFromRow) } as Awaited<ReturnType<Backend["runMatch"]>>;
  },
  async requestCounsellor(id) {
    const { data: u } = await supabase.auth.getUser();
    must(await supabase.from("messages").insert({ request_id: id, sender: u.user?.id, body: "I would like to talk to a counsellor before choosing." }));
  },
  async savePersonal(id, i) {
    must(await supabase.from("request_personal").upsert({
      request_id: id, full_name: i.fullName, date_of_birth: i.dateOfBirth || null, sex: i.sex, nationality: i.nationality, phone: i.phone, email: i.email,
      address: i.address, region: i.region, passport_number: i.passportNumber, passport_issue: i.passportIssue || null, passport_expiry: i.passportExpiry || null,
      passport_to_follow: i.passportToFollow, guardian: i.guardian, english: { medium: i.englishMedium, test: i.englishTest, score: i.englishScore },
      statement: i.statement, funding_plan: i.fundingPlan, emergency: i.emergency,
    }));
  },
  async uploadDocument(id, docType, file, onProgress) {
    let path: string | null = null;
    if (file) {
      const ext = file.type === "application/pdf" ? "pdf" : file.type.split("/")[1] ?? "jpg";
      path = `${id}/${docType}/${crypto.randomUUID()}.${ext}`;
      onProgress?.(10);
      must(await supabase.storage.from("student-docs").upload(path, file, { contentType: file.type, upsert: false }));
      onProgress?.(100);
    }
    const old = must(await supabase.from("documents").select("id").eq("request_id", id).eq("doc_type", docType)) as Row[];
    const row = must(await supabase.from("documents").insert({ request_id: id, doc_type: docType, status: file ? "uploaded" : "to_follow", storage_path: path, mime: file?.type ?? null, size_bytes: file?.size ?? null }).select("*").single());
    if (old.length) await supabase.from("documents").delete().in("id", old.map((o) => o.id));
    return docFromRow(row);
  },
  async removeDocument(docId) {
    must(await supabase.from("documents").delete().eq("id", docId));
  },
  async documentUrl(docId) {
    const r = await fn<{ url?: string; error?: string }>("doc-url", { documentId: docId });
    if (!r.url) throw new Error(r.error ?? "Could not open document");
    return r.url;
  },
  async startPayment(id, method, msisdn, reference) {
    return fn("pay", { requestId: id, method, msisdn, reference });
  },
  async getPayment(paymentId) {
    const { data } = await supabase.from("payments").select("*").eq("id", paymentId).maybeSingle();
    return data ? paymentFromRow(data) : null;
  },
  fileDetail: studentDetail,
  async sendMessage(id, body, fromStaff = false) {
    const { data: u } = await supabase.auth.getUser();
    must(await supabase.from("messages").insert({ request_id: id, sender: u.user?.id, body, from_staff: fromStaff }));
  },
  async bookConsultation(id, slotId) {
    must(await supabase.rpc("book_consultation", { rid: id, slot: slotId }));
  },
  async requestProgrammeChange(id, programmeIds) {
    must(await supabase.from("programme_change_requests").insert({ request_id: id, programme_ids: programmeIds }));
  },
  async exportMyData() {
    return must(await supabase.rpc("my_data"));
  },
  async requestDeletion(id) {
    must(await supabase.rpc("request_deletion", { rid: id }));
  },
  async sendCode(contact) {
    const phone = normalizePhone(contact);
    const { data: s } = await supabase.auth.getSession();
    // An anonymous student links the contact to the same account; otherwise sign in.
    if (s.session?.user.is_anonymous) {
      must(await supabase.auth.updateUser(phone ? { phone } : { email: contact.trim() }));
    } else {
      must(await supabase.auth.signInWithOtp(phone ? { phone, options: { shouldCreateUser: false } } : { email: contact.trim(), options: { shouldCreateUser: false } }));
    }
  },
  async verifyCode(contact, code) {
    const phone = normalizePhone(contact);
    const { data: s } = await supabase.auth.getSession();
    const linking = !!s.session?.user.is_anonymous;
    const { error } = phone
      ? await supabase.auth.verifyOtp({ phone, token: code, type: linking ? "phone_change" : "sms" })
      : await supabase.auth.verifyOtp({ email: contact.trim(), token: code, type: linking ? "email_change" : "email" });
    return !error;
  },
  async contactLinked() {
    const { data } = await supabase.auth.getUser();
    return !!data.user && !data.user.is_anonymous;
  },
  async signOutStudent() {
    await supabase.auth.signOut();
  },

  // ---------------------------------------------------------------- staff
  staffMe: me,
  async staffSignIn(email, password) {
    must(await supabase.auth.signInWithPassword({ email, password }));
    const factors = must(await supabase.auth.mfa.listFactors());
    if (factors.totp.length) return { needsMfa: true };
    const enrol = must(await supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: "TUSOME Pathways" }));
    sessionStorage.setItem("pw-enrol-factor", enrol.id);
    return { needsMfa: true, enrolQr: enrol.totp.qr_code, enrolSecret: enrol.totp.secret };
  },
  async staffVerifyMfa(code) {
    const enrolling = sessionStorage.getItem("pw-enrol-factor");
    const factorId = enrolling ?? must(await supabase.auth.mfa.listFactors()).totp[0]?.id;
    if (!factorId) throw new Error("No authenticator set up");
    must(await supabase.auth.mfa.challengeAndVerify({ factorId, code }));
    sessionStorage.removeItem("pw-enrol-factor");
    const m = await me();
    if (!m) throw new Error("This account is not an active TUSOME staff account.");
    return m;
  },
  async staffSignOut() {
    await supabase.auth.signOut();
  },
  async staffOverview() {
    return (must(await supabase.rpc("staff_overview")) as Row[]).map((s) => ({
      id: s.user_id, role: s.role, name: s.full_name, phone: s.phone, email: s.email, active: s.active, createdAt: s.created_at,
      lastSignInAt: s.last_sign_in_at, mfaEnrolled: s.mfa_enrolled, openFiles: s.open_files, scholarshipEditor: !!s.scholarship_editor,
    }));
  },
  async inviteStaff(i) {
    const r = await fn<{ userId?: string; error?: string }>("staff-admin", { action: "invite", ...i });
    if (!r.userId) throw new Error(r.error ?? "Could not send the invitation.");
  },
  async updateStaff(id, p) {
    const row: Row = {};
    if (p.role !== undefined) row.role = p.role;
    if (p.name !== undefined) row.full_name = p.name;
    if (p.phone !== undefined) row.phone = p.phone;
    if (p.active !== undefined) row.active = p.active;
    if (p.scholarshipEditor !== undefined) row.scholarship_editor = p.scholarshipEditor;
    must(await supabase.from("staff").update(row).eq("user_id", id));
  },
  async resendInvite(id) {
    const r = await fn<{ ok?: boolean; error?: string }>("staff-admin", { action: "resend", userId: id });
    if (!r.ok) throw new Error(r.error ?? "Could not resend the invitation.");
  },
  async staffAcceptInvite() {
    // supabase-js reads the tokens from the link when the client starts.
    const { data } = await supabase.auth.getSession();
    return !!data.session && !data.session.user.is_anonymous;
  },
  async staffSetPassword(password) {
    must(await supabase.auth.updateUser({ password }));
    await supabase.auth.signOut();
  },
  async listStaff() {
    return (must(await supabase.from("staff").select("*").eq("active", true)) as Row[]).map((s) => ({ id: s.user_id, role: s.role, name: s.full_name, phone: s.phone, email: s.email }));
  },
  async inbox() {
    const rows = must(await supabase.from("requests").select("*, request_personal(*), consents(*), documents(*), payments(status), match_runs(shown, created_at)").order("created_at", { ascending: false }).limit(500)) as Row[];
    const profs = (must(await supabase.from("professions").select("id, regulated")) as Row[]);
    const regulated = new Set(profs.filter((p) => p.regulated).map((p) => p.id));
    const allIds = [...new Set(rows.flatMap((r) => r.match_runs?.sort((a: Row, b: Row) => b.created_at.localeCompare(a.created_at))[0]?.shown ?? []))];
    const names = new Map(allIds.length ? (must(await supabase.from("programmes").select("id, name").in("id", allIds)) as Row[]).map((p) => [p.id, p.name]) : []);
    return rows.map((row) => {
      const r = requestFromRow(row);
      const docs = (row.documents ?? []).map(docFromRow);
      const run = row.match_runs?.[0];
      return {
        id: r.id, ref: r.ref, fileNumber: r.fileNumber, stage: r.stage, createdAt: r.createdAt, updatedAt: row.updated_at,
        professionText: r.professionText, level: r.answers.studyLevel ?? "", budgetBandId: r.answers.budgetBandId ?? "",
        destinations: r.answers.destinations ?? [], openToAdvice: !!r.answers.openToAdvice,
        topMatches: (run?.shown ?? r.chosenProgrammeIds).slice(0, 3).map((id: string) => names.get(id) ?? id),
        completeness: completeness(r, row.request_personal ? personalFromRow(row.request_personal, r) : null, currentConsents((row.consents ?? []).map(consentFromRow)), docs, false),
        contactPhone: r.contactPhone, contactEmail: r.contactEmail, assignedCounsellor: r.assignedCounsellor,
        flags: { minor: r.minor, regulated: !!r.professionId && regulated.has(r.professionId), noMatch: r.noMatch, budgetGap: r.budgetGap,
          paymentPending: (row.payments ?? []).some((p: Row) => p.status === "pending") },
        isDemo: r.isDemo,
      };
    });
  },
  async staffFile(id): Promise<StaffFile> {
    const base = await studentDetail(id);
    const [notes, runs, consents, alerts, unis, staff] = await Promise.all([
      supabase.from("notes").select("*").eq("request_id", id).order("created_at", { ascending: false }),
      supabase.from("match_runs").select("*").eq("request_id", id).order("created_at", { ascending: false }).limit(10),
      supabase.from("consents").select("*").eq("request_id", id).order("created_at"),
      supabase.from("staff_alerts").select("*").eq("request_id", id).order("created_at", { ascending: false }),
      supabase.from("universities").select("id, name").order("name"),
      supabase.from("staff").select("user_id, full_name"),
    ]);
    const staffName = new Map((staff.data ?? []).map((s: Row) => [s.user_id, s.full_name]));
    return {
      ...base,
      notes: (notes.data ?? []).map((n: Row) => ({ id: n.id, author: staffName.get(n.author) ?? "Staff", body: n.body, createdAt: n.created_at })),
      matchRuns: (runs.data ?? []).map((m: Row) => ({
        id: m.id, createdAt: m.created_at, engineVersion: m.engine_version,
        shown: (m.result?.shown ?? []).map((s: Row) => ({ programmeId: s.programmeId, score: s.score, factors: s.factors })),
        tanzaniaOption: m.tanzania_option, noMatch: m.no_match, excludedCount: (m.result?.excluded ?? []).length, fewerBecause: m.result?.fewerBecause ?? [],
      })),
      consentLog: (consents.data ?? []).map(consentFromRow),
      alerts: (alerts.data ?? []).map((a: Row) => ({ id: a.id, kind: a.kind, requestId: a.request_id, message: a.message, createdAt: a.created_at, resolvedAt: a.resolved_at })),
      universities: (unis.data ?? []) as { id: string; name: string }[],
    };
  },
  async assignCounsellor(id, counsellorId) {
    must(await supabase.from("requests").update({ assigned_counsellor: counsellorId }).eq("id", id));
  },
  async setStage(id, stage) {
    must(await supabase.from("requests").update({ stage }).eq("id", id));
  },
  async addNote(id, body) {
    const { data: u } = await supabase.auth.getUser();
    must(await supabase.from("notes").insert({ request_id: id, body, author: u.user?.id }));
  },
  async notifyMissingDocs(id) {
    must(await supabase.rpc("notify_missing_documents", { rid: id }));
  },
  async addFollowup(id, f) {
    must(await supabase.from("followups").insert({ request_id: id, university_id: f.universityId, kind: f.kind, event_date: f.eventDate, description: f.description, visible_to_student: f.visibleToStudent }));
  },
  async uploadOfferLetter(id, file) {
    const path = `${id}/offer_letter/${crypto.randomUUID()}.${file.type === "application/pdf" ? "pdf" : "jpg"}`;
    must(await supabase.storage.from("student-docs").upload(path, file, { contentType: file.type }));
    must(await supabase.from("documents").insert({ request_id: id, doc_type: "offer_letter", status: "uploaded", storage_path: path, mime: file.type, size_bytes: file.size }));
  },
  async decideChange(changeId, approve) {
    must(await supabase.rpc("decide_programme_change", { cr: changeId, approve }));
  },
  async resolveAlert(alertId) {
    const { data: u } = await supabase.auth.getUser();
    must(await supabase.from("staff_alerts").update({ resolved_at: new Date().toISOString(), resolved_by: u.user?.id }).eq("id", alertId));
  },
  async alerts() {
    return (must(await supabase.from("staff_alerts").select("*").order("created_at", { ascending: false }).limit(200)) as Row[]).map((a) => ({ id: a.id, kind: a.kind, requestId: a.request_id, message: a.message, createdAt: a.created_at, resolvedAt: a.resolved_at }));
  },
  async universities() {
    return (must(await supabase.from("universities").select("*").order("name")) as Row[]).map(universityFromRow);
  },
  async saveUniversity(u) {
    must(await supabase.from("universities").upsert({ ...universityToRow(u), updated_at: new Date().toISOString() }));
  },
  async programmes() {
    return (must(await supabase.from("programmes").select("*").order("name")) as Row[]).map(programmeFromRow);
  },
  async saveProgramme(p) {
    must(await supabase.from("programmes").upsert({ ...programmeToRow(p), updated_at: new Date().toISOString() }));
  },
  async saveProfession(p) {
    must(await supabase.from("professions").upsert(professionToRow(p)));
  },
  async saveSettings(key, value) {
    const { data: u } = await supabase.auth.getUser();
    must(await supabase.from("settings").upsert({ key, value, updated_at: new Date().toISOString(), updated_by: u.user?.id }));
  },
  async getSettings(key) {
    const { data } = await supabase.from("settings").select("value").eq("key", key).maybeSingle();
    return data?.value ?? null;
  },
  async saveContent(key, lang, body) {
    must(await supabase.from("content").upsert({ key, lang, body }));
  },
  async financePayments() {
    return (must(await supabase.rpc("finance_payments")) as Row[]).map((p) => ({ id: p.id, fileNumber: p.file_number, ref: p.ref, amount: p.amount, method: p.method, provider: p.provider, providerRef: p.provider_ref, msisdn: p.msisdn, status: p.status, failureReason: p.failure_reason, receiptNumber: p.receipt_number, createdAt: p.created_at }));
  },
  async recordRefund(paymentId, note) {
    must(await supabase.rpc("record_refund", { pid: paymentId, note }));
  },
  async confirmManualPayment(paymentId) {
    must(await supabase.rpc("confirm_manual_payment", { pid: paymentId }));
  },
  async rejectManualPayment(paymentId, reason) {
    must(await supabase.rpc("reject_manual_payment", { pid: paymentId, reason }));
  },
  async analyticsRows() {
    return must(await supabase.rpc("analytics_rows")) as AnalyticsRow[];
  },
  async introBookings() {
    return (must(await supabase.from("intro_bookings").select("*, consultation_slots(*)").order("created_at", { ascending: false }).limit(300)) as Row[]).map((b) => ({
      id: b.id, name: b.name, phone: b.phone, topic: b.topic, lang: b.lang, consentVersion: b.consent_version, status: b.status, staffNote: b.staff_note, createdAt: b.created_at,
      slot: { id: b.slot_id, startsAt: b.consultation_slots?.starts_at, endsAt: b.consultation_slots?.ends_at, mode: b.consultation_slots?.mode, location: b.consultation_slots?.location ?? "", counsellorId: b.consultation_slots?.counsellor_id },
    }));
  },
  async updateIntro(id, p) {
    const row: Row = { updated_at: new Date().toISOString() };
    if (p.status) row.status = p.status;
    if (p.staffNote !== undefined) row.staff_note = p.staffNote;
    must(await supabase.from("intro_bookings").update(row).eq("id", id));
  },
  async scholarships() {
    return (must(await supabase.from("scholarships").select("*").order("deadline", { ascending: true, nullsFirst: false })) as Row[]).map((r) => ({ ...scholarshipFromRow(r), verified: !!r.verified, active: !!r.active }));
  },
  async saveScholarship(x) {
    must(await supabase.from("scholarships").upsert({ ...scholarshipToRow(x), updated_at: new Date().toISOString() }));
  },
  async callbacks() {
    return (must(await supabase.from("callback_requests").select("*").order("created_at", { ascending: false }).limit(300)) as Row[]).map((c) => ({
      id: c.id, name: c.name, phone: c.phone, preferredTime: c.preferred_time, topic: c.topic, lang: c.lang, consentVersion: c.consent_version,
      status: c.status, handledBy: c.handled_by, staffNote: c.staff_note, createdAt: c.created_at,
    }));
  },
  async updateCallback(id, p) {
    const row: Row = {};
    if (p.status) row.status = p.status;
    if (p.staffNote !== undefined) row.staff_note = p.staffNote;
    must(await supabase.from("callback_requests").update(row).eq("id", id));
  },
  async slots() {
    return (must(await supabase.from("consultation_slots").select("*, consultations(id)").order("starts_at")) as Row[]).map((s) => ({ id: s.id, counsellorId: s.counsellor_id, startsAt: s.starts_at, endsAt: s.ends_at, mode: s.mode, location: s.location, booked: (s.consultations ?? []).length > 0 }));
  },
  async addSlot(s) {
    must(await supabase.from("consultation_slots").insert({ counsellor_id: s.counsellorId, starts_at: s.startsAt, ends_at: s.endsAt, mode: s.mode, location: s.location }));
  },
  async removeSlot(id) {
    must(await supabase.from("consultation_slots").delete().eq("id", id));
  },
};

